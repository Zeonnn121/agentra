package com.agentra.backend.user.dto;

import com.agentra.backend.user.entity.UserRole;
import jakarta.validation.constraints.Size;

public record UpdateTeamMemberRequest(
        @Size(min = 2, max = 100, message = "Name must be between 2 and 100 characters.")
        String name,

        UserRole role,

        @Size(max = 100, message = "Department must not exceed 100 characters.")
        String department,

        Boolean isActive
) {
}
