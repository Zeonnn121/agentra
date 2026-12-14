package com.agentra.backend.document.dto;

import com.agentra.backend.document.entity.DocumentAccessLevel;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record UpdateDocumentAccessRequest(
        @NotNull(message = "Access level is required (PUBLIC, INTERNAL, MANAGER, or ADMIN_ONLY).")
        DocumentAccessLevel accessLevel,

        @Size(max = 100, message = "Department must not exceed 100 characters.")
        String department,

        UUID ownerUserId
) {
}
