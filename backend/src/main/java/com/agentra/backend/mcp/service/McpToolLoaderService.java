package com.agentra.backend.mcp.service;

import com.agentra.backend.chat.model.AgentExecutionContext;
import com.agentra.backend.mcp.dto.McpTestResponse;
import com.agentra.backend.mcp.dto.McpToolDefinition;
import com.agentra.backend.mcp.entity.McpServerConfig;
import com.agentra.backend.mcp.tool.McpRemoteTool;
import com.agentra.backend.tool.AgentTool;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class McpToolLoaderService {

    private static final Logger log = LoggerFactory.getLogger(McpToolLoaderService.class);

    private final McpServerService mcpServerService;
    private final McpClientService mcpClientService;

    public McpToolLoaderService(
            McpServerService mcpServerService,
            McpClientService mcpClientService
    ) {
        this.mcpServerService = mcpServerService;
        this.mcpClientService = mcpClientService;
    }

    public List<AgentTool> loadToolsForContext(AgentExecutionContext context) {
        List<McpServerConfig> activeServers = mcpServerService.getActiveServersForChat(
                context.companyId(),
                context.authenticated()
        );

        if (activeServers.isEmpty()) {
            return List.of();
        }

        List<AgentTool> remoteTools = new ArrayList<>();
        for (McpServerConfig server : activeServers) {
            try {
                String decryptedAuth = mcpServerService.decryptAuthHeader(server);
                List<McpToolDefinition> definitions = mcpClientService.listTools(
                        server.getServerUrl(),
                        decryptedAuth
                );
                for (McpToolDefinition def : definitions) {
                    remoteTools.add(new McpRemoteTool(server, decryptedAuth, def, mcpClientService));
                }
            } catch (Exception ex) {
                log.warn(
                        "Skipping unreachable MCP server '{}' (id={}, companyId={}): {}",
                        server.getName(),
                        server.getId(),
                        context.companyId(),
                        ex.getMessage()
                );
            }
        }

        return remoteTools;
    }

    public McpTestResponse testServerConnection(UUID companyId, UUID serverId) {
        McpServerConfig server = mcpServerService.getCompanyServerOrThrow(companyId, serverId);
        try {
            String decryptedAuth = mcpServerService.decryptAuthHeader(server);
            List<McpToolDefinition> definitions = mcpClientService.listTools(
                    server.getServerUrl(),
                    decryptedAuth
            );
            List<String> toolNames = definitions.stream()
                    .map(McpToolDefinition::name)
                    .toList();

            return new McpTestResponse(
                    server.getId(),
                    server.getName(),
                    true,
                    toolNames.size(),
                    toolNames,
                    null
            );
        } catch (Exception ex) {
            return new McpTestResponse(
                    server.getId(),
                    server.getName(),
                    false,
                    0,
                    List.of(),
                    ex.getMessage()
            );
        }
    }
}