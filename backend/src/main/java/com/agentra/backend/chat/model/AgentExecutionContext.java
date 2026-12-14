package com.agentra.backend.chat.model;

import java.util.UUID;

public record AgentExecutionContext(
        UUID companyId,
        UUID userId,          // null when anonymous widget visitor
        String userName,      // null when anonymous
        String userEmail,     // null when anonymous
        String role,          // "COMPANY_ADMIN", "MANAGER", "EMPLOYEE", or "ANONYMOUS"
        int clearanceLevel,   // 0=VISITOR, 1=EMPLOYEE, 2=MANAGER, 3=COMPANY_ADMIN
        String department,    // nullable
        boolean authenticated
) {
    public static AgentExecutionContext anonymous(UUID companyId) {
        return new AgentExecutionContext(companyId, null, null, null, "ANONYMOUS", 0, null, false);
    }

    public static AgentExecutionContext authenticated(
            UUID companyId,
            UUID userId,
            String userName,
            String userEmail,
            String role,
            int clearanceLevel,
            String department
    ) {
        return new AgentExecutionContext(
                companyId,
                userId,
                userName,
                userEmail,
                role,
                clearanceLevel,
                department,
                true
        );
    }

    public boolean isAdmin() {
        return authenticated && "COMPANY_ADMIN".equalsIgnoreCase(role);
    }
}