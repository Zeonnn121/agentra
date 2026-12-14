package com.agentra.backend.chat.controller;

import com.agentra.backend.chat.dto.ChatRequest;
import com.agentra.backend.chat.dto.ChatResponse;
import com.agentra.backend.chat.model.AgentExecutionContext;
import com.agentra.backend.chat.service.ChatService;
import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.security.AuthenticatedUser;
import com.agentra.backend.user.entity.User;
import com.agentra.backend.user.repository.UserRepository;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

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
        User user = userRepository.findById(currentUser.userId())
                .orElseThrow(() -> new ResourceNotFoundException("Authenticated user not found."));

        AgentExecutionContext context = AgentExecutionContext.authenticated(
                user.getCompanyId(),
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole().name(),
                user.getRole().getClearanceLevel(),
                user.getDepartment()
        );

        return ResponseEntity.ok(chatService.chat(context, request));
    }
}