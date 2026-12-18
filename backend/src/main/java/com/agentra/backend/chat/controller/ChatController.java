package com.agentra.backend.chat.controller;

import com.agentra.backend.chat.dto.ChatMessageResponse;
import com.agentra.backend.chat.dto.ChatRequest;
import com.agentra.backend.chat.dto.ChatResponse;
import com.agentra.backend.chat.dto.ChatSessionSummaryResponse;
import com.agentra.backend.chat.model.AgentExecutionContext;
import com.agentra.backend.chat.service.ChatService;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.security.AuthenticatedUser;
import com.agentra.backend.user.entity.User;
import com.agentra.backend.user.repository.UserRepository;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/chat")
public class ChatController {

    private final ChatService chatService;
    private final UserRepository userRepository;

    public ChatController(ChatService chatService, UserRepository userRepository) {
        this.chatService = chatService;
        this.userRepository = userRepository;
    }

    @PostMapping
    public ResponseEntity<ChatResponse> chat(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody ChatRequest request
    ) {
        AgentExecutionContext context = resolveExecutionContext(currentUser);
        return ResponseEntity.ok(chatService.chat(context, request));
    }

    @PostMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamChat(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody ChatRequest request
    ) {
        AgentExecutionContext context = resolveExecutionContext(currentUser);
        return chatService.streamChat(context, request);
    }

    @GetMapping("/sessions")
    public ResponseEntity<List<ChatSessionSummaryResponse>> listSessions(
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        AgentExecutionContext context = resolveExecutionContext(currentUser);
        return ResponseEntity.ok(chatService.listSessions(context.companyId(), context.userId()));
    }

    @GetMapping("/sessions/{sessionId}/messages")
    public ResponseEntity<List<ChatMessageResponse>> getSessionMessages(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable UUID sessionId
    ) {
        AgentExecutionContext context = resolveExecutionContext(currentUser);
        return ResponseEntity.ok(chatService.getSessionMessages(context, sessionId, null));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ResponseEntity<Void> deleteSession(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable UUID sessionId
    ) {
        AgentExecutionContext context = resolveExecutionContext(currentUser);
        chatService.deleteSession(context, sessionId, null);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/sessions")
    public ResponseEntity<Void> deleteAllSessions(
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        AgentExecutionContext context = resolveExecutionContext(currentUser);
        chatService.deleteAllUserSessions(context.companyId(), context.userId());
        return ResponseEntity.noContent().build();
    }

    private AgentExecutionContext resolveExecutionContext(AuthenticatedUser currentUser) {
        User user = userRepository.findById(currentUser.userId())
                .orElseThrow(() -> new ResourceNotFoundException("Authenticated user not found."));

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
}