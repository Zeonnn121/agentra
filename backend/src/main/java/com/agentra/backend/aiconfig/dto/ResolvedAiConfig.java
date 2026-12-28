package com.agentra.backend.aiconfig.dto;

import com.agentra.backend.aiconfig.entity.AiProvider;

public record ResolvedAiConfig(
        AiProvider provider,
        String modelName,
        String apiKey,
        String baseUrl
) {
}
