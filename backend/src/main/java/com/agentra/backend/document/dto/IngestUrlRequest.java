package com.agentra.backend.document.dto;

import com.agentra.backend.document.entity.DocumentAccessLevel;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record IngestUrlRequest(
        @NotBlank(message = "URL is required.")
        @Size(max = 2000, message = "URL must not exceed 2000 characters.")
        String url,

        @Size(max = 200, message = "Title must not exceed 200 characters.")
        String title,

        DocumentAccessLevel accessLevel,

        @Size(max = 100, message = "Department must not exceed 100 characters.")
        String department,

        UUID ownerUserId
) {
}
