package com.agentra.backend.aiconfig.controller;

import com.agentra.backend.aiconfig.dto.AiConfigResponse;
import com.agentra.backend.aiconfig.dto.AiProviderMetadataResponse;
import com.agentra.backend.aiconfig.dto.UpsertAiConfigRequest;
import com.agentra.backend.aiconfig.entity.AiProvider;
import com.agentra.backend.aiconfig.service.AiProviderConfigService;
import com.agentra.backend.security.AuthenticatedUser;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/ai-config")
public class AiProviderConfigController {

    private final AiProviderConfigService configService;

    public AiProviderConfigController(AiProviderConfigService configService) {
        this.configService = configService;
    }

    @PutMapping
    public ResponseEntity<AiConfigResponse> upsertActiveConfig(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody UpsertAiConfigRequest request
    ) {
        AiConfigResponse response = configService.upsertConfig(currentUser.companyId(), request);
        return ResponseEntity.ok(response);
    }

    @GetMapping
    public ResponseEntity<AiConfigResponse> getActiveConfig(
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return ResponseEntity.ok(configService.getActiveConfig(currentUser.companyId()));
    }

    @GetMapping("/providers")
    public ResponseEntity<List<AiProviderMetadataResponse>> listProviders(
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return ResponseEntity.ok(configService.listProviders(currentUser.companyId()));
    }

    @DeleteMapping("/{provider}")
    public ResponseEntity<Void> deleteProviderConfig(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable AiProvider provider
    ) {
        configService.deleteProviderConfig(currentUser.companyId(), provider);
        return ResponseEntity.noContent().build();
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
