package com.agentra.backend.mcp.dto;

import com.agentra.backend.mcp.entity.McpServerConfig;

import java.time.OffsetDateTime;
import java.util.UUID;

public record McpServerResponse(
        UUID id,
        UUID companyId,
        String name,
        String serverUrl,
        boolean hasAuthHeader,
        boolean allowInPublicWidget,
        boolean isActive,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static McpServerResponse from(McpServerConfig config) {
        boolean hasAuth = config.getEncryptedAuthHeader() != null && !config.getEncryptedAuthHeader().isBlank();
        return new McpServerResponse(
                config.getId(),
                config.getCompanyId(),
                config.getName(),
                config.getServerUrl(),
                hasAuth,
                config.isAllowInPublicWidget(),
                config.isActive(),
                config.getCreatedAt(),
                config.getUpdatedAt()
        );
    }
}