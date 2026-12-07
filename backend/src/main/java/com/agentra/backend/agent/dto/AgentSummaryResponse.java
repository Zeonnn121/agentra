package com.agentra.backend.agent.dto;

import com.agentra.backend.agent.entity.Agent;

import java.util.UUID;

public record AgentSummaryResponse(
        UUID id,
        String name,
        boolean isActive,
        String embedKey,
        String allowedOrigins
) {
    public static AgentSummaryResponse from(Agent agent) {
        return new AgentSummaryResponse(
                agent.getId(),
                agent.getName(),
                agent.isActive(),
                agent.getEmbedKey(),
                agent.getAllowedOrigins()
        );
    }
}