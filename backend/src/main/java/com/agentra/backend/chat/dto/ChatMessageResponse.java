package com.agentra.backend.chat.dto;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record ChatMessageResponse(
        UUID id,
        String role,
        String content,
        List<SourceCitation> sources,
        OffsetDateTime createdAt
) {
}
