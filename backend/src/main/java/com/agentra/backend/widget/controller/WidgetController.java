package com.agentra.backend.widget.controller;

import com.agentra.backend.chat.dto.ChatMessageResponse;
import com.agentra.backend.chat.dto.ChatRequest;
import com.agentra.backend.user.dto.AuthResponse;
import com.agentra.backend.user.dto.GoogleOAuthRequest;
import com.agentra.backend.user.dto.LoginRequest;
import com.agentra.backend.widget.dto.WidgetChatResponse;
import com.agentra.backend.widget.dto.WidgetConfigResponse;
import com.agentra.backend.widget.service.WidgetService;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/widget")
public class WidgetController {

    private final WidgetService widgetService;

    public WidgetController(WidgetService widgetService) {
        this.widgetService = widgetService;
    }

    @GetMapping("/{embedKey}/config")
    public ResponseEntity<WidgetConfigResponse> getWidgetConfig(
            @PathVariable String embedKey,
            @RequestHeader(value = "Origin", required = false) String origin
    ) {
        return ResponseEntity.ok(widgetService.getConfig(embedKey, origin));
    }

    @PostMapping("/{embedKey}/chat")
    public ResponseEntity<WidgetChatResponse> chat(
            @PathVariable String embedKey,
            @RequestHeader(value = "Origin", required = false) String origin,
            @RequestHeader(value = "X-Agentra-Visitor-Token", required = false) String visitorToken,
            Authentication authentication,
            @Valid @RequestBody ChatRequest request
    ) {
        return ResponseEntity.ok(widgetService.chat(embedKey, origin, authentication, visitorToken, request));
    }

    @PostMapping(value = "/{embedKey}/chat/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamChat(
            @PathVariable String embedKey,
            @RequestHeader(value = "Origin", required = false) String origin,
            @RequestHeader(value = "X-Agentra-Visitor-Token", required = false) String visitorToken,
            Authentication authentication,
            @Valid @RequestBody ChatRequest request
    ) {
        return widgetService.streamChat(embedKey, origin, authentication, visitorToken, request);
    }

    @GetMapping("/{embedKey}/sessions/{sessionId}/messages")
    public ResponseEntity<List<ChatMessageResponse>> getSessionMessages(
            @PathVariable String embedKey,
            @PathVariable UUID sessionId,
            @RequestHeader(value = "Origin", required = false) String origin,
            @RequestHeader(value = "X-Agentra-Visitor-Token", required = false) String visitorToken,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                widgetService.getSessionMessages(embedKey, origin, authentication, visitorToken, sessionId)
        );
    }

    @DeleteMapping("/{embedKey}/sessions/{sessionId}")
    public ResponseEntity<Void> deleteSession(
            @PathVariable String embedKey,
            @PathVariable UUID sessionId,
            @RequestHeader(value = "Origin", required = false) String origin,
            @RequestHeader(value = "X-Agentra-Visitor-Token", required = false) String visitorToken,
            Authentication authentication
    ) {
        widgetService.deleteSession(embedKey, origin, authentication, visitorToken, sessionId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{embedKey}/auth/login")
    public ResponseEntity<AuthResponse> login(
            @PathVariable String embedKey,
            @RequestHeader(value = "Origin", required = false) String origin,
            @Valid @RequestBody LoginRequest request
    ) {
        return ResponseEntity.ok(widgetService.login(embedKey, origin, request));
    }

    @PostMapping("/{embedKey}/auth/oauth/google")
    public ResponseEntity<AuthResponse> loginWithGoogle(
            @PathVariable String embedKey,
            @RequestHeader(value = "Origin", required = false) String origin,
            @Valid @RequestBody GoogleOAuthRequest request
    ) {
        return ResponseEntity.ok(widgetService.loginWithGoogle(embedKey, origin, request));
    }
}