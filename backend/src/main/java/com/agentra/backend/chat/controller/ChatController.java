package com.agentra.backend.chat.controller;

import com.agentra.backend.chat.dto.ChatRequest;
import com.agentra.backend.chat.dto.ChatResponse;
import com.agentra.backend.chat.service.ChatService;
import com.agentra.backend.security.AuthenticatedUser;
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

    public ChatController(ChatService chatService) {
        this.chatService = chatService;
    }

    @PostMapping
    public ResponseEntity<ChatResponse> chat(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody ChatRequest request
    ) {
        return ResponseEntity.ok(chatService.chat(currentUser.companyId(), request));
    }
}