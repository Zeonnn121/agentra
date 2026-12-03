package com.agentra.backend.aiconfig.service;

import com.agentra.backend.aiconfig.dto.AiConfigResponse;
import com.agentra.backend.aiconfig.dto.UpsertAiConfigRequest;
import com.agentra.backend.aiconfig.entity.AiProvider;
import com.agentra.backend.aiconfig.entity.AiProviderConfig;
import com.agentra.backend.aiconfig.repository.AiProviderConfigRepository;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.common.security.ApiKeyEncryptionService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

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
    public AiConfigResponse upsertGeminiConfig(UUID companyId, UpsertAiConfigRequest request) {
        String encryptedKey = encryptionService.encrypt(request.apiKey().trim());
        String normalizedModel = request.modelName().trim();

        AiProviderConfig config = configRepository
                .findByCompanyIdAndProvider(companyId, AiProvider.GEMINI)
                .map(existing -> {
                    existing.setEncryptedApiKey(encryptedKey);
                    existing.setModelName(normalizedModel);
                    return existing;
                })
                .orElseGet(() -> new AiProviderConfig(
                        companyId,
                        AiProvider.GEMINI,
                        encryptedKey,
                        normalizedModel
                ));

        AiProviderConfig saved = configRepository.save(config);
        return AiConfigResponse.from(saved);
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

    // Internal use only (e.g., RAG & Chatbot services) — never expose via REST controller
    @Transactional(readOnly = true)
    public String getDecryptedGeminiApiKey(UUID companyId) {
        AiProviderConfig config = configRepository
                .findByCompanyIdAndProvider(companyId, AiProvider.GEMINI)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Gemini AI configuration not found for this company."
                ));
        return encryptionService.decrypt(config.getEncryptedApiKey());
    }
}