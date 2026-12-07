package com.agentra.backend.widget.service;

import com.agentra.backend.agent.entity.Agent;
import com.agentra.backend.agent.repository.AgentRepository;
import com.agentra.backend.chat.dto.ChatRequest;
import com.agentra.backend.chat.dto.ChatResponse;
import com.agentra.backend.chat.service.ChatService;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.widget.dto.WidgetChatResponse;
import com.agentra.backend.widget.dto.WidgetConfigResponse;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;

@Service
public class WidgetService {

    private final AgentRepository agentRepository;
    private final ChatService chatService;

    public WidgetService(AgentRepository agentRepository, ChatService chatService) {
        this.agentRepository = agentRepository;
        this.chatService = chatService;
    }

    @Transactional(readOnly = true)
    public WidgetConfigResponse getConfig(String embedKey, String requestOrigin) {
        Agent agent = resolveAgent(embedKey);
        validateOrigin(agent, requestOrigin);
        return new WidgetConfigResponse(agent.getName(), agent.isActive());
    }

    public WidgetChatResponse chat(String embedKey, String requestOrigin, ChatRequest request) {
        Agent agent = resolveAgent(embedKey);
        validateOrigin(agent, requestOrigin);

        ChatResponse response = chatService.chat(agent.getCompanyId(), request);
        return new WidgetChatResponse(
                response.agentName(),
                response.reply(),
                response.grounded(),
                response.sources(),
                response.timestamp()
        );
    }

    private Agent resolveAgent(String embedKey) {
        if (embedKey == null || embedKey.isBlank()) {
            throw new ResourceNotFoundException("Invalid widget embed key.");
        }
        return agentRepository.findByEmbedKey(embedKey.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Widget not found for the provided embed key."));
    }

    private void validateOrigin(Agent agent, String requestOrigin) {
        String configured = agent.getAllowedOrigins();
        // If no domain whitelist is configured, allow all origins (useful during setup/testing)
        if (configured == null || configured.isBlank()) {
            return;
        }

        if (requestOrigin == null || requestOrigin.isBlank()) {
            throw new AccessDeniedException("Missing Origin header for domain-restricted widget.");
        }

        String normalizedRequestOrigin = normalizeOrigin(requestOrigin);
        boolean allowed = Arrays.stream(configured.split(","))
                .map(this::normalizeOrigin)
                .filter(origin -> !origin.isEmpty())
                .anyMatch(origin -> origin.equalsIgnoreCase(normalizedRequestOrigin));

        if (!allowed) {
            throw new AccessDeniedException("Origin '" + requestOrigin + "' is not allowed for this widget.");
        }
    }

    private String normalizeOrigin(String origin) {
        String trimmed = origin.trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed;
    }
}