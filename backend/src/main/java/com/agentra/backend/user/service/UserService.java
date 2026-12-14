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
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.Map;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final CompanyRepository companyRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RestClient googleRestClient;
    private final String googleClientId;

    public UserService(
            UserRepository userRepository,
            CompanyRepository companyRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            @Value("${agentra.oauth.google.client-id:}") String googleClientId
    ) {
        this.userRepository = userRepository;
        this.companyRepository = companyRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.googleClientId = googleClientId == null ? "" : googleClientId.trim();
        this.googleRestClient = RestClient.builder()
                .baseUrl("https://oauth2.googleapis.com")
                .build();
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

    @Transactional
    public AuthResponse authenticateWithGoogle(String idToken) {
        if (googleClientId.isEmpty()) {
            throw new IllegalStateException("Google OAuth2 client ID is not configured.");
        }

        Map<String, Object> tokenInfo;
        try {
            tokenInfo = googleRestClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/tokeninfo")
                            .queryParam("id_token", idToken.trim())
                            .build())
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
        } catch (RestClientResponseException ex) {
            throw new InvalidCredentialsException("Invalid Google ID token.");
        }

        if (tokenInfo == null) {
            throw new InvalidCredentialsException("Invalid Google ID token.");
        }

        String audience = String.valueOf(tokenInfo.getOrDefault("aud", "")).trim();
        if (!googleClientId.equals(audience)) {
            throw new InvalidCredentialsException("Google ID token audience mismatch.");
        }

        Object emailVerifiedRaw = tokenInfo.get("email_verified");
        boolean emailVerified = Boolean.TRUE.equals(emailVerifiedRaw)
                || "true".equalsIgnoreCase(String.valueOf(emailVerifiedRaw));
        if (!emailVerified) {
            throw new InvalidCredentialsException("Google account email is not verified.");
        }

        String email = tokenInfo.get("email") != null ? String.valueOf(tokenInfo.get("email")).trim().toLowerCase() : "";
        String sub = tokenInfo.get("sub") != null ? String.valueOf(tokenInfo.get("sub")).trim() : "";
        if (email.isEmpty() || sub.isEmpty()) {
            throw new InvalidCredentialsException("Google ID token is missing required identity claims.");
        }

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new AccessDeniedException(
                        "No Agentra workspace account exists for this Google email."
                ));

        if (!user.isActive()) {
            throw new InvalidCredentialsException("User account is inactive.");
        }

        boolean needsLinkUpdate = !"GOOGLE".equals(user.getOauthProvider())
                || !sub.equals(user.getOauthSubject());
        if (needsLinkUpdate) {
            user.setOauthProvider("GOOGLE");
            user.setOauthSubject(sub);
            user = userRepository.save(user);
        }

        String token = jwtService.generateToken(user);
        return AuthResponse.bearer(token, jwtService.getExpirationMs(), UserResponse.from(user));
    }
}