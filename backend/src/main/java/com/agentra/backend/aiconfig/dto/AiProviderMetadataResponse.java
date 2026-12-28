package com.agentra.backend.aiconfig.dto;

import com.agentra.backend.aiconfig.entity.AiProvider;

import java.util.List;

public record AiProviderMetadataResponse(
        AiProvider provider,
        String displayName,
        String defaultBaseUrl,
        boolean requiresApiKey,
        List<String> exampleModels,
        AiConfigResponse configured
) {
}
