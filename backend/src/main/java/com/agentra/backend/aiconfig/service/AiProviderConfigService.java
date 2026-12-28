package com.agentra.backend.aiconfig.service;

import com.agentra.backend.aiconfig.dto.AiConfigResponse;
import com.agentra.backend.aiconfig.dto.AiProviderMetadataResponse;
import com.agentra.backend.aiconfig.dto.ResolvedAiConfig;
import com.agentra.backend.aiconfig.dto.UpsertAiConfigRequest;
import com.agentra.backend.aiconfig.entity.AiProvider;
import com.agentra.backend.aiconfig.entity.AiProviderConfig;
import com.agentra.backend.aiconfig.repository.AiProviderConfigRepository;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.common.security.ApiKeyEncryptionService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AiProviderConfigService {

    private final AiProviderConfigRepository configRepository;
    private final ApiKeyEncryptionService encryptionService;

    public AiProviderConfigService(
            AiProviderConfigRepository configRepository,
            ApiKeyEncryptionService encryptionService
    ) {
        this.configRepository = configRepository;
        this.encryptionService = encryptionService;
    }

    @Transactional
    public AiConfigResponse upsertConfig(UUID companyId, UpsertAiConfigRequest request) {
        AiProvider provider = request.provider() != null ? request.provider() : AiProvider.GEMINI;
        String normalizedModel = request.modelName().trim();
        String normalizedBaseUrl = normalizeBaseUrl(request.baseUrl(), provider);
        boolean setActive = request.isActive() == null || request.isActive();

        AiProviderConfig existing = configRepository
                .findByCompanyIdAndProvider(companyId, provider)
                .orElse(null);

        String rawKey = request.apiKey() == null ? "" : request.apiKey().trim();
        String encryptedKey;
        if (!rawKey.isEmpty()) {
            encryptedKey = encryptionService.encrypt(rawKey);
        } else if (existing != null && existing.getEncryptedApiKey() != null && !existing.getEncryptedApiKey().isBlank()) {
            // Allow updating modelName/baseUrl/isActive without re-pasting the key.
            encryptedKey = existing.getEncryptedApiKey();
        } else if (!provider.isRequiresApiKey()) {
            // Local/custom endpoints like Ollama may not require an API key.
            encryptedKey = "";
        } else {
            throw new IllegalArgumentException(
                    provider.getDisplayName() + " API key is required."
            );
        }

        if (provider == AiProvider.OPENAI_COMPATIBLE && (normalizedBaseUrl == null || normalizedBaseUrl.isBlank())) {
            throw new IllegalArgumentException("Base URL is required for OPENAI_COMPATIBLE provider.");
        }

        if (setActive) {
            List<AiProviderConfig> allConfigs = configRepository.findByCompanyIdOrderByUpdatedAtDesc(companyId);
            for (AiProviderConfig item : allConfigs) {
                if (item.getProvider() != provider && item.isActive()) {
                    item.setActive(false);
                }
            }
            configRepository.saveAll(allConfigs);
        }

        AiProviderConfig config;
        if (existing != null) {
            existing.setEncryptedApiKey(encryptedKey);
            existing.setModelName(normalizedModel);
            existing.setBaseUrl(normalizedBaseUrl);
            existing.setActive(setActive);
            config = existing;
        } else {
            config = new AiProviderConfig(
                    companyId,
                    provider,
                    encryptedKey,
                    normalizedModel,
                    normalizedBaseUrl,
                    setActive
            );
        }

        AiProviderConfig saved = configRepository.save(config);
        return AiConfigResponse.from(saved);
    }

    @Transactional
    public AiConfigResponse upsertGeminiConfig(UUID companyId, UpsertAiConfigRequest request) {
        return upsertConfig(
                companyId,
                new UpsertAiConfigRequest(
                        AiProvider.GEMINI,
                        request.apiKey(),
                        request.modelName(),
                        request.baseUrl(),
                        request.isActive()
                )
        );
    }

    @Transactional(readOnly = true)
    public AiConfigResponse getActiveConfig(UUID companyId) {
        AiProviderConfig config = findActiveOrFallback(companyId);
        return AiConfigResponse.from(config);
    }

    @Transactional(readOnly = true)
    public List<AiProviderMetadataResponse> listProviders(UUID companyId) {
        Map<AiProvider, AiProviderConfig> configuredByProvider = configRepository
                .findByCompanyIdOrderByUpdatedAtDesc(companyId)
                .stream()
                .collect(Collectors.toMap(
                        AiProviderConfig::getProvider,
                        Function.identity(),
                        (a, b) -> a
                ));

        return Arrays.stream(AiProvider.values())
                .map(provider -> {
                    AiProviderConfig cfg = configuredByProvider.get(provider);
                    return new AiProviderMetadataResponse(
                            provider,
                            provider.getDisplayName(),
                            provider.getDefaultBaseUrl(),
                            provider.isRequiresApiKey(),
                            provider.getExampleModels(),
                            cfg != null ? AiConfigResponse.from(cfg) : null
                    );
                })
                .toList();
    }

    @Transactional
    public void deleteProviderConfig(UUID companyId, AiProvider provider) {
        if (!configRepository.existsByCompanyIdAndProvider(companyId, provider)) {
            throw new ResourceNotFoundException(
                    provider.getDisplayName() + " AI configuration not found for this company."
            );
        }
        configRepository.deleteByCompanyIdAndProvider(companyId, provider);
    }

    @Transactional(readOnly = true)
    public AiConfigResponse getGeminiConfig(UUID companyId) {
        AiProviderConfig config = configRepository
                .findByCompanyIdAndProvider(companyId, AiProvider.GEMINI)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Gemini AI configuration not found for this company."
                ));
        return AiConfigResponse.from(config);
    }

    // Internal use only (e.g., ChatService) — never expose decrypted key via REST controller
    @Transactional(readOnly = true)
    public ResolvedAiConfig getActiveRuntimeConfig(UUID companyId) {
        AiProviderConfig config = findActiveOrFallback(companyId);
        String decryptedKey = (config.getEncryptedApiKey() == null || config.getEncryptedApiKey().isBlank())
                ? ""
                : encryptionService.decrypt(config.getEncryptedApiKey());
        String baseUrl = normalizeBaseUrl(config.getBaseUrl(), config.getProvider());
        return new ResolvedAiConfig(
                config.getProvider(),
                config.getModelName(),
                decryptedKey,
                baseUrl
        );
    }

    // Internal use only (e.g., RAG & embedding services) — never expose via REST controller
    @Transactional(readOnly = true)
    public String getDecryptedGeminiApiKey(UUID companyId) {
        AiProviderConfig config = configRepository
                .findByCompanyIdAndProvider(companyId, AiProvider.GEMINI)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Gemini AI configuration not found for this company (required for vector embeddings)."
                ));
        return encryptionService.decrypt(config.getEncryptedApiKey());
    }

    private AiProviderConfig findActiveOrFallback(UUID companyId) {
        return configRepository
                .findFirstByCompanyIdAndActiveTrueOrderByUpdatedAtDesc(companyId)
                .or(() -> configRepository.findByCompanyIdAndProvider(companyId, AiProvider.GEMINI))
                .or(() -> configRepository.findByCompanyIdOrderByUpdatedAtDesc(companyId).stream().findFirst())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "No AI provider configuration found for this company."
                ));
    }

    private String normalizeBaseUrl(String rawBaseUrl, AiProvider provider) {
        String candidate = rawBaseUrl == null ? "" : rawBaseUrl.trim();
        if (candidate.isEmpty()) {
            return provider.getDefaultBaseUrl().isEmpty() ? null : provider.getDefaultBaseUrl();
        }
        while (candidate.endsWith("/")) {
            candidate = candidate.substring(0, candidate.length() - 1);
        }
        if (!candidate.startsWith("http://") && !candidate.startsWith("https://")) {
            throw new IllegalArgumentException("Base URL must start with http:// or https://");
        }
        return candidate;
    }
}
