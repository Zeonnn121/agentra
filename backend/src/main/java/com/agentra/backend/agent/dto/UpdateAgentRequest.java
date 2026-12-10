package com.agentra.backend.agent.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateAgentRequest(
        @NotBlank(message = "Agent name is required.")
        @Size(max = 120, message = "Agent name must not exceed 120 characters.")
        String name,

        @NotBlank(message = "System prompt is required.")
        @Size(max = 8000, message = "System prompt must not exceed 8000 characters.")
        String systemPrompt,

        @NotNull(message = "isActive flag is required.")
        Boolean isActive,

        @Size(max = 2000, message = "Allowed origins must not exceed 2000 characters.")
        String allowedOrigins,

        @Pattern(
                regexp = "^(PUBLIC|EMPLOYEE_ONLY|HYBRID)$",
                flags = Pattern.Flag.CASE_INSENSITIVE,
                message = "authMode must be PUBLIC, EMPLOYEE_ONLY, or HYBRID."
        )
        String authMode
) {
}