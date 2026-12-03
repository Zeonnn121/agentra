package com.agentra.backend.aiconfig.controller;

import com.agentra.backend.aiconfig.dto.AiConfigResponse;
import com.agentra.backend.aiconfig.dto.UpsertAiConfigRequest;
import com.agentra.backend.aiconfig.service.AiProviderConfigService;
import com.agentra.backend.security.AuthenticatedUser;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai-config")
public class AiProviderConfigController {

    private final AiProviderConfigService configService;

    public AiProviderConfigController(AiProviderConfigService configService) {
        this.configService = configService;
    }

    @PutMapping("/gemini")
    public ResponseEntity<AiConfigResponse> upsertGeminiConfig(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody UpsertAiConfigRequest request
    ) {
        AiConfigResponse response = configService.upsertGeminiConfig(currentUser.companyId(), request);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/gemini")
    public ResponseEntity<AiConfigResponse> getGeminiConfig(
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return ResponseEntity.ok(configService.getGeminiConfig(currentUser.companyId()));
    }
}