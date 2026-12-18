package com.agentra.backend.widget.service;

import com.agentra.backend.agent.entity.Agent;
import com.agentra.backend.agent.repository.AgentRepository;
import com.agentra.backend.chat.dto.ChatMessageResponse;
import com.agentra.backend.chat.dto.ChatRequest;
import com.agentra.backend.chat.dto.ChatResponse;
import com.agentra.backend.chat.model.AgentExecutionContext;
import com.agentra.backend.chat.service.ChatService;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.security.AuthenticatedUser;
import com.agentra.backend.user.dto.AuthResponse;
import com.agentra.backend.user.dto.GoogleOAuthRequest;
import com.agentra.backend.user.dto.LoginRequest;
import com.agentra.backend.user.entity.User;
import com.agentra.backend.user.repository.UserRepository;
import com.agentra.backend.user.service.UserService;
import com.agentra.backend.widget.dto.WidgetChatResponse;
import com.agentra.backend.widget.dto.WidgetConfigResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;

@Service
public class WidgetService {

    private final AgentRepository agentRepository;
    private final ChatService chatService;
    private final UserRepository userRepository;
    private final UserService userService;
    private final String googleClientId;

    public WidgetService(
            AgentRepository agentRepository,
            ChatService chatService,
            UserRepository userRepository,
            UserService userService,
            @Value("${agentra.oauth.google.client-id:}") String googleClientId
    ) {
        this.agentRepository = agentRepository;
        this.chatService = chatService;
        this.userRepository = userRepository;
        this.userService = userService;
        this.googleClientId = (googleClientId == null || googleClientId.isBlank()) ? null : googleClientId.trim();
    }

    @Transactional(readOnly = true)
    public WidgetConfigResponse getConfig(String embedKey, String requestOrigin) {
        Agent agent = resolveAgent(embedKey);
        validateOrigin(agent, requestOrigin);
        return new WidgetConfigResponse(agent.getName(), agent.isActive(), agent.getAuthMode(), googleClientId);
    }

    public WidgetChatResponse chat(
            String embedKey,
            String requestOrigin,
            Authentication authentication,
            String visitorTokenHeader,
            ChatRequest request
    ) {
        PreparedWidgetChat prepared = prepareWidgetChat(
                embedKey,
                requestOrigin,
                authentication,
                visitorTokenHeader,
                request
        );

        ChatResponse response = chatService.chat(prepared.context(), prepared.effectiveRequest());
        return new WidgetChatResponse(
                response.sessionId(),
                response.agentName(),
                response.reply(),
                response.grounded(),
                response.sources(),
                response.timestamp()
        );
    }

    public SseEmitter streamChat(
            String embedKey,
            String requestOrigin,
            Authentication authentication,
            String visitorTokenHeader,
            ChatRequest request
    ) {
        PreparedWidgetChat prepared = prepareWidgetChat(
                embedKey,
                requestOrigin,
                authentication,
                visitorTokenHeader,
                request
        );
        return chatService.streamChat(prepared.context(), prepared.effectiveRequest());
    }

    private PreparedWidgetChat prepareWidgetChat(
            String embedKey,
            String requestOrigin,
            Authentication authentication,
            String visitorTokenHeader,
            ChatRequest request
    ) {
        Agent agent = resolveAgent(embedKey);
        validateOrigin(agent, requestOrigin);

        AgentExecutionContext context = resolveExecutionContext(agent, authentication);
        String resolvedVisitorToken = resolveVisitorToken(request.visitorToken(), visitorTokenHeader);
        ChatRequest effectiveRequest = new ChatRequest(request.message(), request.sessionId(), resolvedVisitorToken);
        return new PreparedWidgetChat(context, effectiveRequest);
    }

    private record PreparedWidgetChat(AgentExecutionContext context, ChatRequest effectiveRequest) {
    }

    @Transactional(readOnly = true)
    public List<ChatMessageResponse> getSessionMessages(
            String embedKey,
            String requestOrigin,
            Authentication authentication,
            String visitorTokenHeader,
            UUID sessionId
    ) {
        Agent agent = resolveActiveAgentAndValidateOrigin(embedKey, requestOrigin);
        AgentExecutionContext context = resolveExecutionContext(agent, authentication);
        return chatService.getSessionMessages(context, sessionId, visitorTokenHeader);
    }

    @Transactional
    public void deleteSession(
            String embedKey,
            String requestOrigin,
            Authentication authentication,
            String visitorTokenHeader,
            UUID sessionId
    ) {
        Agent agent = resolveActiveAgentAndValidateOrigin(embedKey, requestOrigin);
        AgentExecutionContext context = resolveExecutionContext(agent, authentication);
        chatService.deleteSession(context, sessionId, visitorTokenHeader);
    }

    private String resolveVisitorToken(String bodyToken, String headerToken) {
        if (headerToken != null && !headerToken.isBlank()) {
            return headerToken.trim();
        }
        if (bodyToken != null && !bodyToken.isBlank()) {
            return bodyToken.trim();
        }
        return null;
    }

    @Transactional(readOnly = true)
    public AuthResponse login(String embedKey, String requestOrigin, LoginRequest request) {
        Agent agent = resolveActiveAgentAndValidateOrigin(embedKey, requestOrigin);
        AuthResponse authResponse = userService.authenticate(request);
        verifySameTenant(agent, authResponse);
        return authResponse;
    }

    @Transactional
    public AuthResponse loginWithGoogle(String embedKey, String requestOrigin, GoogleOAuthRequest request) {
        Agent agent = resolveActiveAgentAndValidateOrigin(embedKey, requestOrigin);
        AuthResponse authResponse = userService.authenticateWithGoogle(request.idToken());
        verifySameTenant(agent, authResponse);
        return authResponse;
    }

    private Agent resolveActiveAgentAndValidateOrigin(String embedKey, String requestOrigin) {
        Agent agent = resolveAgent(embedKey);
        if (!agent.isActive()) {
            throw new AccessDeniedException("This assistant is currently inactive.");
        }
        validateOrigin(agent, requestOrigin);
        return agent;
    }

    private void verifySameTenant(Agent agent, AuthResponse authResponse) {
        if (authResponse.user() == null || !agent.getCompanyId().equals(authResponse.user().companyId())) {
            throw new AccessDeniedException("You do not belong to this organization's workspace.");
        }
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
                    user.getRole().name(),
                    user.getRole().getClearanceLevel(),
                    user.getDepartment()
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