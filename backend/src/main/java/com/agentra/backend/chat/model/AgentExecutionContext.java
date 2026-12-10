package com.agentra.backend.chat.model;

import java.util.UUID;

public record AgentExecutionContext(
        UUID companyId,
        UUID userId,          // null when anonymous widget visitor
        String userName,      // null when anonymous
        String userEmail,     // null when anonymous
        String role,          // "COMPANY_ADMIN", "EMPLOYEE", or "ANONYMOUS"
        boolean authenticated
) {
    public static AgentExecutionContext anonymous(UUID companyId) {
        return new AgentExecutionContext(companyId, null, null, null, "ANONYMOUS", false);
    }

    public static AgentExecutionContext authenticated(
            UUID companyId, UUID userId, String userName, String userEmail, String role
    ) {
        return new AgentExecutionContext(companyId, userId, userName, userEmail, role, true);
    }
}