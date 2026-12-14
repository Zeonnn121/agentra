package com.agentra.backend.widget.controller;

import com.agentra.backend.chat.dto.ChatRequest;
import com.agentra.backend.user.dto.AuthResponse;
import com.agentra.backend.user.dto.GoogleOAuthRequest;
import com.agentra.backend.user.dto.LoginRequest;
import com.agentra.backend.widget.dto.WidgetChatResponse;
import com.agentra.backend.widget.dto.WidgetConfigResponse;
import com.agentra.backend.widget.service.WidgetService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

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
            Authentication authentication,
            @Valid @RequestBody ChatRequest request
    ) {
        return ResponseEntity.ok(widgetService.chat(embedKey, origin, authentication, request));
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