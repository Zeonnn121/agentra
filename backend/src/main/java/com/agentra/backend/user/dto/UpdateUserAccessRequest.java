package com.agentra.backend.user.dto;

import com.agentra.backend.user.entity.UserRole;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateUserAccessRequest(
        @NotNull(message = "Role is required (EMPLOYEE, MANAGER, or COMPANY_ADMIN).")
        UserRole role,

        @Size(max = 100, message = "Department must not exceed 100 characters.")
        String department
) {
}
