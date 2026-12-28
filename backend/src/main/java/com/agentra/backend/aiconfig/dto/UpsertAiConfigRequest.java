package com.agentra.backend.aiconfig.dto;

import com.agentra.backend.aiconfig.entity.AiProvider;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpsertAiConfigRequest(
        AiProvider provider,

        @Size(max = 512, message = "API key length is invalid.")
        String apiKey,

        @NotBlank(message = "Model name is required.")
        @Size(max = 150, message = "Model name must not exceed 150 characters.")
        String modelName,

        @Size(max = 500, message = "Base URL must not exceed 500 characters.")
        String baseUrl,

        Boolean isActive
) {
    /** Convenience constructor for backward-compatible Gemini-only callers. */
    public UpsertAiConfigRequest(String apiKey, String modelName) {
        this(AiProvider.GEMINI, apiKey, modelName, null, true);
    }
}
