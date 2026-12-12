package com.agentra.backend.mcp.tool;

import com.agentra.backend.chat.model.AgentExecutionContext;
import com.agentra.backend.mcp.dto.McpToolDefinition;
import com.agentra.backend.mcp.entity.McpServerConfig;
import com.agentra.backend.mcp.service.McpClientService;
import com.agentra.backend.tool.AgentTool;
import com.agentra.backend.tool.ToolExecutionResult;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class McpRemoteTool implements AgentTool {

    private final McpServerConfig serverConfig;
    private final String decryptedAuthHeader;
    private final McpToolDefinition definition;
    private final McpClientService mcpClientService;
    private final String exposedName;
    private final Map<String, Object> sanitizedSchema;

    public McpRemoteTool(
            McpServerConfig serverConfig,
            String decryptedAuthHeader,
            McpToolDefinition definition,
            McpClientService mcpClientService
    ) {
        this.serverConfig = serverConfig;
        this.decryptedAuthHeader = decryptedAuthHeader;
        this.definition = definition;
        this.mcpClientService = mcpClientService;
        this.exposedName = buildNamespacedToolName(serverConfig.getName(), definition.name());
        this.sanitizedSchema = sanitizeSchema(definition.inputSchema());
    }

    @Override
    public String name() {
        return exposedName;
    }

    @Override
    public String description() {
        return "[" + serverConfig.getName() + "] " + definition.description();
    }

    @Override
    public Map<String, Object> parametersSchema() {
        return sanitizedSchema;
    }

    @Override
    public boolean requiresAuth() {
        return !serverConfig.isAllowInPublicWidget();
    }

    @Override
    public ToolExecutionResult execute(AgentExecutionContext context, Map<String, Object> arguments) {
        Map<String, Object> result = mcpClientService.callTool(
                serverConfig.getServerUrl(),
                decryptedAuthHeader,
                context,
                definition.name(),
                arguments
        );
        return ToolExecutionResult.of(result);
    }

    private static String buildNamespacedToolName(String serverName, String toolName) {
        String serverSlug = sanitizeIdentifier(serverName);
        if (serverSlug.length() > 16) {
            serverSlug = serverSlug.substring(0, 16);
        }
        String toolSlug = sanitizeIdentifier(toolName);
        String combined = "mcp_" + serverSlug + "__" + toolSlug;
        return combined.length() <= 64 ? combined : combined.substring(0, 64);
    }

    private static String sanitizeIdentifier(String raw) {
        String cleaned = raw == null ? "tool" : raw.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_]", "_");
        cleaned = cleaned.replaceAll("_+", "_").replaceAll("^_+|_+$", "");
        return cleaned.isEmpty() ? "tool" : cleaned;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> sanitizeSchema(Map<String, Object> rawSchema) {
        if (rawSchema == null || rawSchema.isEmpty()) {
            return null;
        }

        Object propertiesObj = rawSchema.get("properties");
        if (propertiesObj instanceof Map<?, ?> propsMap && propsMap.isEmpty()) {
            return null;
        }

        return sanitizeNode(rawSchema);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> sanitizeNode(Map<String, Object> node) {
        Map<String, Object> clean = new LinkedHashMap<>();

        Object typeObj = node.get("type");
        if (typeObj instanceof String typeStr && !typeStr.isBlank()) {
            clean.put("type", typeStr.toUpperCase(Locale.ROOT));
        }

        Object descObj = node.get("description");
        if (descObj instanceof String desc && !desc.isBlank()) {
            clean.put("description", desc);
        }

        Object enumObj = node.get("enum");
        if (enumObj instanceof List<?> enumList && !enumList.isEmpty()) {
            clean.put("enum", enumList);
        }

        Object requiredObj = node.get("required");
        if (requiredObj instanceof List<?> reqList && !reqList.isEmpty()) {
            clean.put("required", reqList);
        }

        Object propertiesObj = node.get("properties");
        if (propertiesObj instanceof Map<?, ?> propsMap && !propsMap.isEmpty()) {
            Map<String, Object> cleanProps = new LinkedHashMap<>();
            for (Map.Entry<?, ?> entry : propsMap.entrySet()) {
                if (entry.getValue() instanceof Map<?, ?> propSchema) {
                    cleanProps.put(String.valueOf(entry.getKey()), sanitizeNode((Map<String, Object>) propSchema));
                }
            }
            clean.put("properties", cleanProps);
        }

        Object itemsObj = node.get("items");
        if (itemsObj instanceof Map<?, ?> itemsSchema) {
            clean.put("items", sanitizeNode((Map<String, Object>) itemsSchema));
        }

        return clean;
    }
}