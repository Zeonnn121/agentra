package com.agentra.backend.chat.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChatRequest(
        @NotBlank(message = "Message must not be empty.")
        @Size(max = 16000, message = "Message must not exceed 16000 characters.")
        String message
) {
}