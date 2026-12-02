package com.agentra.backend.user.service;

import com.agentra.backend.common.exception.DuplicateResourceException;
import com.agentra.backend.common.exception.InvalidCredentialsException;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.company.repository.CompanyRepository;
import com.agentra.backend.security.JwtService;
import com.agentra.backend.user.dto.AuthResponse;
import com.agentra.backend.user.dto.LoginRequest;
import com.agentra.backend.user.dto.RegisterUserRequest;
import com.agentra.backend.user.dto.UserResponse;
import com.agentra.backend.user.entity.User;
import com.agentra.backend.user.entity.UserRole;
import com.agentra.backend.user.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final CompanyRepository companyRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public UserService(
            UserRepository userRepository,
            CompanyRepository companyRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService
    ) {
        this.userRepository = userRepository;
        this.companyRepository = companyRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public UserResponse registerUser(RegisterUserRequest request) {
        if (request.role() == UserRole.SUPER_ADMIN) {
            throw new AccessDeniedException("Cannot register with role SUPER_ADMIN.");
        }

        if (!companyRepository.existsById(request.companyId())) {
            throw new ResourceNotFoundException("Company not found with id: " + request.companyId());
        }

        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new DuplicateResourceException("A user with email '" + normalizedEmail + "' already exists.");
        }

        String passwordHash = passwordEncoder.encode(request.password());

        User user = new User(
                request.companyId(),
                request.name().trim(),
                normalizedEmail,
                passwordHash,
                request.role()
        );

        User savedUser = userRepository.save(user);
        return UserResponse.from(savedUser);
    }

    @Transactional(readOnly = true)
    public AuthResponse authenticate(LoginRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();

        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new InvalidCredentialsException("Invalid email or password."));

        if (!user.isActive()) {
            throw new InvalidCredentialsException("User account is inactive.");
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new InvalidCredentialsException("Invalid email or password.");
        }

        String token = jwtService.generateToken(user);
        return AuthResponse.bearer(token, jwtService.getExpirationMs(), UserResponse.from(user));
    }
}