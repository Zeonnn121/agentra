package com.agentra.backend.chat.service;

import com.agentra.backend.agent.entity.Agent;
import com.agentra.backend.agent.repository.AgentRepository;
import com.agentra.backend.aiconfig.dto.AiConfigResponse;
import com.agentra.backend.aiconfig.service.AiProviderConfigService;
import com.agentra.backend.chat.dto.ChatRequest;
import com.agentra.backend.chat.dto.ChatResponse;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

@Service
public class ChatService {

    private final AgentRepository agentRepository;
    private final AiProviderConfigService aiConfigService;
    private final GeminiClientService geminiClientService;

    public ChatService(
            AgentRepository agentRepository,
            AiProviderConfigService aiConfigService,
            GeminiClientService geminiClientService
    ) {
        this.agentRepository = agentRepository;
        this.aiConfigService = aiConfigService;
        this.geminiClientService = geminiClientService;
    }

    @Transactional(readOnly = true)
    public ChatResponse chat(UUID companyId, ChatRequest request) {
        Agent agent = agentRepository.findByCompanyId(companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Agent not found for this company."));

        if (!agent.isActive()) {
            throw new AccessDeniedException(
                    "This company's AI agent is currently inactive. Ask your Company Admin to activate it."
            );
        }

        AiConfigResponse config = aiConfigService.getGeminiConfig(companyId);
        String decryptedApiKey = aiConfigService.getDecryptedGeminiApiKey(companyId);

        String reply = geminiClientService.generateReply(
                decryptedApiKey,
                config.modelName(),
                agent.getSystemPrompt(),
                request.message().trim()
        );

        return new ChatResponse(
                companyId,
                agent.getId(),
                agent.getName(),
                config.modelName(),
                reply,
                OffsetDateTime.now(ZoneOffset.UTC)
        );
    }
}