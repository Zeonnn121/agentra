package com.agentra.backend.admin.dto;

import jakarta.validation.constraints.NotBlank;

public record SuperAdminLoginRequest(
        @NotBlank(message = "Username is required.")
        String username,

        @NotBlank(message = "Password is required.")
        String password
) {
}