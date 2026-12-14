package com.agentra.backend.user.service;

import com.agentra.backend.common.exception.DuplicateResourceException;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.user.dto.CreateTeamMemberRequest;
import com.agentra.backend.user.dto.UpdateTeamMemberRequest;
import com.agentra.backend.user.dto.UpdateUserAccessRequest;
import com.agentra.backend.user.dto.UserResponse;
import com.agentra.backend.user.entity.User;
import com.agentra.backend.user.entity.UserRole;
import com.agentra.backend.user.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@Service
public class TeamService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public TeamService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public List<UserResponse> listMembers(UUID companyId) {
        return userRepository.findByCompanyId(companyId)
                .stream()
                .sorted(Comparator.comparing(User::getCreatedAt))
                .map(UserResponse::from)
                .toList();
    }

    @Transactional
    public UserResponse createMember(UUID companyId, CreateTeamMemberRequest request) {
        if (request.role() == UserRole.SUPER_ADMIN) {
            throw new AccessDeniedException("Cannot create a team member with role SUPER_ADMIN.");
        }

        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new DuplicateResourceException(
                    "A user with email '" + normalizedEmail + "' already exists."
            );
        }

        User member = new User(
                companyId,
                request.name().trim(),
                normalizedEmail,
                passwordEncoder.encode(request.password()),
                request.role()
        );
        member.setDepartment(request.department());

        return UserResponse.from(userRepository.save(member));
    }

    @Transactional
    public UserResponse updateMember(
            UUID companyId,
            UUID actingUserId,
            UUID memberId,
            UpdateTeamMemberRequest request
    ) {
        User member = userRepository.findById(memberId)
                .filter(user -> user.getCompanyId().equals(companyId))
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Team member not found with id: " + memberId
                ));

        if (member.getRole() == UserRole.SUPER_ADMIN) {
            throw new AccessDeniedException(
                    "Super admin accounts cannot be managed from a company workspace."
            );
        }

        if (request.role() == UserRole.SUPER_ADMIN) {
            throw new AccessDeniedException("Cannot assign the SUPER_ADMIN role.");
        }

        boolean isSelf = member.getId().equals(actingUserId);

        if (isSelf && request.role() != null && request.role() != member.getRole()) {
            throw new AccessDeniedException("You cannot change your own role.");
        }

        if (isSelf && Boolean.FALSE.equals(request.isActive())) {
            throw new AccessDeniedException("You cannot deactivate your own account.");
        }

        if (request.name() != null) {
            member.setName(request.name().trim());
        }
        if (request.role() != null) {
            member.setRole(request.role());
        }
        if (request.department() != null) {
            member.setDepartment(request.department());
        }
        if (request.isActive() != null) {
            member.setActive(request.isActive());
        }

        return UserResponse.from(userRepository.save(member));
    }

    @Transactional
    public UserResponse updateUserAccess(
            UUID companyId,
            UUID actingUserId,
            UUID userId,
            UpdateUserAccessRequest request
    ) {
        User member = userRepository.findById(userId)
                .filter(user -> user.getCompanyId().equals(companyId))
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Team member not found with id: " + userId
                ));

        if (member.getRole() == UserRole.SUPER_ADMIN) {
            throw new AccessDeniedException(
                    "Super admin accounts cannot be managed from a company workspace."
            );
        }

        if (request.role() == UserRole.SUPER_ADMIN) {
            throw new AccessDeniedException("Cannot assign the SUPER_ADMIN role.");
        }

        boolean isSelf = member.getId().equals(actingUserId);
        if (isSelf && request.role() != member.getRole()) {
            throw new AccessDeniedException("You cannot change your own role.");
        }

        member.setRole(request.role());
        member.setDepartment(request.department());

        return UserResponse.from(userRepository.save(member));
    }
}
