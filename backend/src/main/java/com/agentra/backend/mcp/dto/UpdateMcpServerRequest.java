package com.agentra.backend.mcp.dto;

import jakarta.validation.constraints.Size;

public record UpdateMcpServerRequest(
        @Size(max = 120, message = "Server name must not exceed 120 characters.")
        String name,

        @Size(max = 2000, message = "Server URL must not exceed 2000 characters.")
        String serverUrl,

        @Size(max = 2000, message = "Auth header must not exceed 2000 characters.")
        String authHeader,

        Boolean clearAuthHeader,
        Boolean allowInPublicWidget,
        Boolean isActive
) {
}