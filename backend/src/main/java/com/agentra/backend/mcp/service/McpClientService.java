package com.agentra.backend.mcp.service;

import com.agentra.backend.chat.model.AgentExecutionContext;
import com.agentra.backend.mcp.dto.McpToolDefinition;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class McpClientService {

    private static final String MCP_PROTOCOL_VERSION = "2025-03-26";

    private static final ParameterizedTypeReference<Map<String, Object>> MAP_TYPE =
            new ParameterizedTypeReference<>() {
            };

    private final RestClient restClient;
    private final McpUrlValidator urlValidator;

    public McpClientService(McpUrlValidator urlValidator) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(10));

        this.restClient = RestClient.builder()
                .requestFactory(requestFactory)
                .build();
        this.urlValidator = urlValidator;
    }

    @SuppressWarnings("unchecked")
    public List<McpToolDefinition> listTools(String serverUrl, String decryptedAuthHeader) {
        String safeUrl = urlValidator.validateAndNormalize(serverUrl);
        String sessionId = initializeSession(safeUrl, decryptedAuthHeader);

        Map<String, Object> rpcRequest = Map.of(
                "jsonrpc", "2.0",
                "id", UUID.randomUUID().toString(),
                "method", "tools/list",
                "params", Map.of()
        );

        Map<String, Object> responseBody = postJsonRpc(
                safeUrl,
                decryptedAuthHeader,
                sessionId,
                "tools/list",
                null,
                null,
                rpcRequest
        ).getBody();

        Map<String, Object> result = extractRpcResult(responseBody, "tools/list");
        Object toolsObj = result.get("tools");
        if (!(toolsObj instanceof List<?> rawTools)) {
            return List.of();
        }

        List<McpToolDefinition> tools = new ArrayList<>();
        for (Object item : rawTools) {
            if (!(item instanceof Map<?, ?> toolMap)) {
                continue;
            }
            String name = toolMap.get("name") == null ? "" : String.valueOf(toolMap.get("name")).trim();
            if (name.isEmpty()) {
                continue;
            }
            String description = toolMap.get("description") == null
                    ? "External MCP tool"
                    : String.valueOf(toolMap.get("description"));
            Map<String, Object> inputSchema = (toolMap.get("inputSchema") instanceof Map<?, ?> schema)
                    ? (Map<String, Object>) schema
                    : Map.of();

            tools.add(new McpToolDefinition(name, description, inputSchema));
        }

        return tools;
    }

    public Map<String, Object> callTool(
            String serverUrl,
            String decryptedAuthHeader,
            AgentExecutionContext context,
            String remoteToolName,
            Map<String, Object> arguments
    ) {
        String safeUrl = urlValidator.validateAndNormalize(serverUrl);
        String sessionId = initializeSession(safeUrl, decryptedAuthHeader);

        Map<String, Object> params = new LinkedHashMap<>();
        params.put("name", remoteToolName);
        params.put("arguments", arguments == null ? Map.of() : arguments);

        Map<String, Object> rpcRequest = Map.of(
                "jsonrpc", "2.0",
                "id", UUID.randomUUID().toString(),
                "method", "tools/call",
                "params", params
        );

        Map<String, Object> responseBody = postJsonRpc(
                safeUrl,
                decryptedAuthHeader,
                sessionId,
                "tools/call",
                remoteToolName,
                context,
                rpcRequest
        ).getBody();

        return extractRpcResult(responseBody, "tools/call");
    }

    private String initializeSession(String safeUrl, String decryptedAuthHeader) {
        Map<String, Object> initRequest = Map.of(
                "jsonrpc", "2.0",
                "id", UUID.randomUUID().toString(),
                "method", "initialize",
                "params", Map.of(
                        "protocolVersion", MCP_PROTOCOL_VERSION,
                        "capabilities", Map.of(),
                        "clientInfo", Map.of(
                                "name", "agentra-mcp-client",
                                "version", "1.0.0"
                        )
                )
        );

        ResponseEntity<Map<String, Object>> response = postJsonRpc(
                safeUrl,
                decryptedAuthHeader,
                null,
                "initialize",
                null,
                null,
                initRequest
        );

        return response.getHeaders().getFirst("Mcp-Session-Id");
    }

    private ResponseEntity<Map<String, Object>> postJsonRpc(
            String safeUrl,
            String decryptedAuthHeader,
            String sessionId,
            String mcpMethod,
            String mcpToolName,
            AgentExecutionContext context,
            Map<String, Object> payload
    ) {
        try {
            return restClient.post()
                    .uri(safeUrl)
                    .contentType(MediaType.APPLICATION_JSON)
                    .headers(headers -> applyHeaders(
                            headers,
                            decryptedAuthHeader,
                            sessionId,
                            mcpMethod,
                            mcpToolName,
                            context
                    ))
                    .body(payload)
                    .retrieve()
                    .toEntity(MAP_TYPE);
        } catch (RestClientResponseException ex) {
            throw new IllegalStateException(
                    "MCP server returned HTTP " + ex.getStatusCode() + ": " + ex.getResponseBodyAsString(),
                    ex
            );
        }
    }

    private void applyHeaders(
            HttpHeaders headers,
            String decryptedAuthHeader,
            String sessionId,
            String mcpMethod,
            String mcpToolName,
            AgentExecutionContext context
    ) {
        headers.set(HttpHeaders.ACCEPT, "application/json, text/event-stream");
        headers.set("MCP-Protocol-Version", MCP_PROTOCOL_VERSION);
        headers.set("Mcp-Method", mcpMethod);

        if (mcpToolName != null && !mcpToolName.isBlank()) {
            headers.set("Mcp-Name", mcpToolName);
        }
        if (sessionId != null && !sessionId.isBlank()) {
            headers.set("Mcp-Session-Id", sessionId);
        }
        if (decryptedAuthHeader != null && !decryptedAuthHeader.isBlank()) {
            headers.set(HttpHeaders.AUTHORIZATION, decryptedAuthHeader);
        }

        if (context != null) {
            headers.set("X-Agentra-Company-Id", context.companyId().toString());
            headers.set("X-Agentra-User-Role", context.role());
            if (context.authenticated()) {
                if (context.userId() != null) {
                    headers.set("X-Agentra-User-Id", context.userId().toString());
                }
                if (context.userEmail() != null) {
                    headers.set("X-Agentra-User-Email", context.userEmail());
                }
                if (context.userName() != null) {
                    headers.set("X-Agentra-User-Name", context.userName());
                }
            }
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> extractRpcResult(Map<String, Object> body, String method) {
        if (body == null) {
            throw new IllegalStateException("Empty JSON-RPC response from MCP server for " + method);
        }

        Object errorObj = body.get("error");
        if (errorObj instanceof Map<?, ?> errorMap) {
            Object message = errorMap.get("message");
            throw new IllegalStateException("MCP " + method + " error: " + (message != null ? message : errorMap));
        }

        Object resultObj = body.get("result");
        if (!(resultObj instanceof Map<?, ?> resultMap)) {
            throw new IllegalStateException("MCP server response missing 'result' object for " + method);
        }

        return (Map<String, Object>) resultMap;
    }
}