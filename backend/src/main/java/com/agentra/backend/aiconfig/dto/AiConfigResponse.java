package com.agentra.backend.aiconfig.dto;

import com.agentra.backend.aiconfig.entity.AiProvider;
import com.agentra.backend.aiconfig.entity.AiProviderConfig;

import java.time.OffsetDateTime;
import java.util.UUID;

public record AiConfigResponse(
        UUID id,
        UUID companyId,
        AiProvider provider,
        String modelName,
        String baseUrl,
        boolean isActive,
        boolean apiKeyConfigured,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static AiConfigResponse from(AiProviderConfig config) {
        return new AiConfigResponse(
                config.getId(),
                config.getCompanyId(),
                config.getProvider(),
                config.getModelName(),
                config.getBaseUrl(),
                config.isActive(),
                config.getEncryptedApiKey() != null && !config.getEncryptedApiKey().isBlank(),
                config.getCreatedAt(),
                config.getUpdatedAt()
        );
    }
}
