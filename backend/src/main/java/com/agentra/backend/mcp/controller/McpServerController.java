package com.agentra.backend.mcp.controller;

import com.agentra.backend.mcp.dto.CreateMcpServerRequest;
import com.agentra.backend.mcp.dto.McpServerResponse;
import com.agentra.backend.mcp.dto.McpTestResponse;
import com.agentra.backend.mcp.dto.UpdateMcpServerRequest;
import com.agentra.backend.mcp.service.McpServerService;
import com.agentra.backend.mcp.service.McpToolLoaderService;
import com.agentra.backend.security.AuthenticatedUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/mcp-servers")
public class McpServerController {

    private final McpServerService mcpServerService;
    private final McpToolLoaderService mcpToolLoaderService;

    public McpServerController(
            McpServerService mcpServerService,
            McpToolLoaderService mcpToolLoaderService
    ) {
        this.mcpServerService = mcpServerService;
        this.mcpToolLoaderService = mcpToolLoaderService;
    }

    @PostMapping
    public ResponseEntity<McpServerResponse> create(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody CreateMcpServerRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(mcpServerService.createServer(currentUser.companyId(), request));
    }

    @GetMapping
    public ResponseEntity<List<McpServerResponse>> list(
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return ResponseEntity.ok(mcpServerService.listServers(currentUser.companyId()));
    }

    @PostMapping("/{serverId}/test")
    public ResponseEntity<McpTestResponse> testConnection(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable UUID serverId
    ) {
        return ResponseEntity.ok(
                mcpToolLoaderService.testServerConnection(currentUser.companyId(), serverId)
        );
    }

    @PatchMapping("/{serverId}")
    public ResponseEntity<McpServerResponse> update(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable UUID serverId,
            @Valid @RequestBody UpdateMcpServerRequest request
    ) {
        return ResponseEntity.ok(mcpServerService.updateServer(currentUser.companyId(), serverId, request));
    }

    @DeleteMapping("/{serverId}")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable UUID serverId
    ) {
        mcpServerService.deleteServer(currentUser.companyId(), serverId);
        return ResponseEntity.noContent().build();
    }
}