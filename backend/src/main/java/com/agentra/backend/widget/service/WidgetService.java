package com.agentra.backend.widget.service;

import com.agentra.backend.agent.entity.Agent;
import com.agentra.backend.agent.repository.AgentRepository;
import com.agentra.backend.chat.dto.ChatRequest;
import com.agentra.backend.chat.dto.ChatResponse;
import com.agentra.backend.chat.model.AgentExecutionContext;
import com.agentra.backend.chat.service.ChatService;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.security.AuthenticatedUser;
import com.agentra.backend.user.entity.User;
import com.agentra.backend.user.repository.UserRepository;
import com.agentra.backend.widget.dto.WidgetChatResponse;
import com.agentra.backend.widget.dto.WidgetConfigResponse;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;

@Service
public class WidgetService {

    private final AgentRepository agentRepository;
    private final ChatService chatService;
    private final UserRepository userRepository;

    public WidgetService(
            AgentRepository agentRepository,
            ChatService chatService,
            UserRepository userRepository
    ) {
        this.agentRepository = agentRepository;
        this.chatService = chatService;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public WidgetConfigResponse getConfig(String embedKey, String requestOrigin) {
        Agent agent = resolveAgent(embedKey);
        validateOrigin(agent, requestOrigin);
        return new WidgetConfigResponse(agent.getName(), agent.isActive(), agent.getAuthMode());
    }

    public WidgetChatResponse chat(
            String embedKey,
            String requestOrigin,
            Authentication authentication,
            ChatRequest request
    ) {
        Agent agent = resolveAgent(embedKey);
        validateOrigin(agent, requestOrigin);

        AgentExecutionContext context = resolveExecutionContext(agent, authentication);

        ChatResponse response = chatService.chat(context, request);
        return new WidgetChatResponse(
                response.agentName(),
                response.reply(),
                response.grounded(),
                response.sources(),
                response.timestamp()
        );
    }

    private AgentExecutionContext resolveExecutionContext(Agent agent, Authentication authentication) {
        boolean isLoggedIn = authentication != null
                && authentication.isAuthenticated()
                && !(authentication instanceof AnonymousAuthenticationToken)
                && authentication.getPrincipal() instanceof AuthenticatedUser;

        if (isLoggedIn) {
            AuthenticatedUser principal = (AuthenticatedUser) authentication.getPrincipal();
            User user = userRepository.findById(principal.userId())
                    .orElseThrow(() -> new AccessDeniedException("User account not found."));

            if (!user.getCompanyId().equals(agent.getCompanyId())) {
                throw new AccessDeniedException("You do not belong to this organization's workspace.");
            }

            return AgentExecutionContext.authenticated(
                    user.getCompanyId(),
                    user.getId(),
                    user.getName(),
                    user.getEmail(),
                    user.getRole().name()
            );
        }

        if ("EMPLOYEE_ONLY".equalsIgnoreCase(agent.getAuthMode())) {
            throw new AccessDeniedException("Employee sign-in is required to chat with this assistant.");
        }

        return AgentExecutionContext.anonymous(agent.getCompanyId());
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