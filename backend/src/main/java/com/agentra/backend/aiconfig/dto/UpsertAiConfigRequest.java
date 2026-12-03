package com.agentra.backend.aiconfig.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpsertAiConfigRequest(
        @NotBlank(message = "Gemini API key is required.")
        @Size(min = 10, max = 256, message = "API key length is invalid.")
        String apiKey,

        @NotBlank(message = "Model name is required (e.g., gemini-3.5-flash-lite or gemini-3.8-flash).")
        @Size(max = 100, message = "Model name must not exceed 100 characters.")
        String modelName
) {
}