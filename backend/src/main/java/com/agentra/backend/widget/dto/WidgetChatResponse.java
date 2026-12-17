package com.agentra.backend.widget.dto;

import com.agentra.backend.chat.dto.SourceCitation;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record WidgetChatResponse(
        UUID sessionId,
        String agentName,
        String reply,
        boolean grounded,
        List<SourceCitation> sources,
        OffsetDateTime timestamp
) {
}