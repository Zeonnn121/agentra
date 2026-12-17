package com.agentra.backend.chat.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record ChatRequest(
        @NotBlank(message = "Message must not be empty.")
        @Size(max = 16000, message = "Message must not exceed 16000 characters.")
        String message,
        UUID sessionId,
        @Size(max = 120, message = "Visitor token must not exceed 120 characters.")
        String visitorToken
) {
    public ChatRequest(String message) {
        this(message, null, null);
    }
}