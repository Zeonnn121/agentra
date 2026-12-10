package com.agentra.backend.agent.dto;

import com.agentra.backend.agent.entity.Agent;

import java.time.OffsetDateTime;
import java.util.UUID;

public record AgentSummaryResponse(
        UUID id,
        UUID companyId,
        String name,
        String systemPrompt,
        boolean isActive,
        String embedKey,
        String allowedOrigins,
        String authMode,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static AgentSummaryResponse from(Agent agent) {
        return new AgentSummaryResponse(
                agent.getId(),
                agent.getCompanyId(),
                agent.getName(),
                agent.getSystemPrompt(),
                agent.isActive(),
                agent.getEmbedKey(),
                agent.getAllowedOrigins(),
                agent.getAuthMode(),
                agent.getCreatedAt(),
                agent.getUpdatedAt()
        );
    }
}