package com.agentra.backend.company.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegisterCompanyRequest(
        @NotBlank(message = "Company name is required.")
        @Size(min = 2, max = 100, message = "Company name must be between 2 and 100 characters.")
        String name,

        @NotBlank(message = "Company slug is required.")
        @Size(min = 2, max = 60, message = "Company slug must be between 2 and 60 characters.")
        @Pattern(
                regexp = "^[a-z0-9]+(?:-[a-z0-9]+)*$",
                message = "Slug must contain only lowercase letters, numbers, and single hyphens (e.g., acme-tech)."
        )
        String slug
) {
}