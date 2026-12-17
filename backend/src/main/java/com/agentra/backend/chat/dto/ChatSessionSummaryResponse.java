package com.agentra.backend.chat.dto;

import com.agentra.backend.chat.entity.ChatSession;

import java.time.OffsetDateTime;
import java.util.UUID;

public record ChatSessionSummaryResponse(
        UUID id,
        UUID agentId,
        String title,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static ChatSessionSummaryResponse from(ChatSession session) {
        return new ChatSessionSummaryResponse(
                session.getId(),
                session.getAgentId(),
                session.getTitle(),
                session.getCreatedAt(),
                session.getUpdatedAt()
        );
    }
}
