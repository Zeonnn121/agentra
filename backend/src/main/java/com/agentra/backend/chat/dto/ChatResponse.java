package com.agentra.backend.chat.dto;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record ChatResponse(
        UUID sessionId,
        UUID companyId,
        UUID agentId,
        String agentName,
        String modelUsed,
        String reply,
        boolean grounded,
        List<SourceCitation> sources,
        OffsetDateTime timestamp
) {
}