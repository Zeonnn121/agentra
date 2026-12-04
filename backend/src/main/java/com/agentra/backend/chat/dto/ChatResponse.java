package com.agentra.backend.chat.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record ChatResponse(
        UUID companyId,
        UUID agentId,
        String agentName,
        String modelUsed,
        String reply,
        OffsetDateTime timestamp
) {
}