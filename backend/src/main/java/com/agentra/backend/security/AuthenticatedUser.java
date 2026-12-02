package com.agentra.backend.security;

import com.agentra.backend.user.entity.UserRole;

import java.util.UUID;

public record AuthenticatedUser(
        UUID userId,
        UUID companyId,
        String email,
        UserRole role
) {
}