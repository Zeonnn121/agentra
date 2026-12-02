package com.agentra.backend.admin.dto;

import com.agentra.backend.user.entity.UserRole;

public record SuperAdminAuthResponse(
        String accessToken,
        String tokenType,
        long expiresInMs,
        String username,
        UserRole role
) {
    public static SuperAdminAuthResponse bearer(String accessToken, long expiresInMs, String username) {
        return new SuperAdminAuthResponse(accessToken, "Bearer", expiresInMs, username, UserRole.SUPER_ADMIN);
    }
}