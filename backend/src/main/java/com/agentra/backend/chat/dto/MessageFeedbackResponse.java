package com.agentra.backend.chat.dto;

import java.util.UUID;

public record MessageFeedbackResponse(
        UUID messageId,
        String feedback
) {
}
