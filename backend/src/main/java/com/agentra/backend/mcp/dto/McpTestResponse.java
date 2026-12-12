package com.agentra.backend.mcp.dto;

import java.util.List;
import java.util.UUID;

public record McpTestResponse(
        UUID serverId,
        String serverName,
        boolean reachable,
        int toolCount,
        List<String> discoveredTools,
        String error
) {
}