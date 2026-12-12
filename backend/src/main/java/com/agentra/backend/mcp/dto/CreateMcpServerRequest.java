package com.agentra.backend.mcp.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateMcpServerRequest(
        @NotBlank(message = "Server name is required.")
        @Size(max = 120, message = "Server name must not exceed 120 characters.")
        String name,

        @NotBlank(message = "Server URL is required.")
        @Size(max = 2000, message = "Server URL must not exceed 2000 characters.")
        String serverUrl,

        @Size(max = 2000, message = "Auth header must not exceed 2000 characters.")
        String authHeader,

        Boolean allowInPublicWidget,
        Boolean isActive
) {
}