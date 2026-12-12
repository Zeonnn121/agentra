package com.agentra.backend.mcp.service;

import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.common.security.ApiKeyEncryptionService;
import com.agentra.backend.mcp.dto.CreateMcpServerRequest;
import com.agentra.backend.mcp.dto.McpServerResponse;
import com.agentra.backend.mcp.dto.UpdateMcpServerRequest;
import com.agentra.backend.mcp.entity.McpServerConfig;
import com.agentra.backend.mcp.repository.McpServerConfigRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class McpServerService {

    private final McpServerConfigRepository repository;
    private final McpUrlValidator urlValidator;
    private final ApiKeyEncryptionService encryptionService;

    public McpServerService(
            McpServerConfigRepository repository,
            McpUrlValidator urlValidator,
            ApiKeyEncryptionService encryptionService
    ) {
        this.repository = repository;
        this.urlValidator = urlValidator;
        this.encryptionService = encryptionService;
    }

    @Transactional
    public McpServerResponse createServer(UUID companyId, CreateMcpServerRequest request) {
        String safeUrl = urlValidator.validateAndNormalize(request.serverUrl());
        String encryptedAuth = encryptIfPresent(request.authHeader());

        McpServerConfig config = new McpServerConfig(
                companyId,
                request.name().trim(),
                safeUrl,
                encryptedAuth,
                Boolean.TRUE.equals(request.allowInPublicWidget()),
                request.isActive() == null || request.isActive()
        );

        return McpServerResponse.from(repository.save(config));
    }

    @Transactional(readOnly = true)
    public List<McpServerResponse> listServers(UUID companyId) {
        return repository.findAllByCompanyIdOrderByCreatedAtDesc(companyId).stream()
                .map(McpServerResponse::from)
                .toList();
    }

    @Transactional
    public McpServerResponse updateServer(UUID companyId, UUID serverId, UpdateMcpServerRequest request) {
        McpServerConfig config = repository.findByIdAndCompanyId(serverId, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("MCP server configuration not found."));

        if (request.name() != null && !request.name().isBlank()) {
            config.setName(request.name().trim());
        }
        if (request.serverUrl() != null && !request.serverUrl().isBlank()) {
            config.setServerUrl(urlValidator.validateAndNormalize(request.serverUrl()));
        }
        if (Boolean.TRUE.equals(request.clearAuthHeader())) {
            config.setEncryptedAuthHeader(null);
        } else if (request.authHeader() != null && !request.authHeader().isBlank()) {
            config.setEncryptedAuthHeader(encryptionService.encrypt(request.authHeader().trim()));
        }
        if (request.allowInPublicWidget() != null) {
            config.setAllowInPublicWidget(request.allowInPublicWidget());
        }
        if (request.isActive() != null) {
            config.setActive(request.isActive());
        }

        return McpServerResponse.from(repository.save(config));
    }

    @Transactional
    public void deleteServer(UUID companyId, UUID serverId) {
        McpServerConfig config = repository.findByIdAndCompanyId(serverId, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("MCP server configuration not found."));
        repository.delete(config);
    }

    @Transactional(readOnly = true)
    public List<McpServerConfig> getActiveServersForChat(UUID companyId, boolean authenticatedUser) {
        return repository.findAllByCompanyIdAndIsActiveTrue(companyId).stream()
                .filter(server -> authenticatedUser || server.isAllowInPublicWidget())
                .toList();
    }

    @Transactional(readOnly = true)
    public McpServerConfig getCompanyServerOrThrow(UUID companyId, UUID serverId) {
        return repository.findByIdAndCompanyId(serverId, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("MCP server configuration not found."));
    }

    public String decryptAuthHeader(McpServerConfig config) {
        if (config.getEncryptedAuthHeader() == null || config.getEncryptedAuthHeader().isBlank()) {
            return null;
        }
        return encryptionService.decrypt(config.getEncryptedAuthHeader());
    }

    private String encryptIfPresent(String rawAuthHeader) {
        if (rawAuthHeader == null || rawAuthHeader.isBlank()) {
            return null;
        }
        return encryptionService.encrypt(rawAuthHeader.trim());
    }
}