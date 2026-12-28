package com.agentra.backend.chat.service;

import org.springframework.stereotype.Service;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
public class AnthropicClientService {

    private static final String DEFAULT_BASE_URL = "https://api.anthropic.com";
    private static final String ANTHROPIC_VERSION = "2023-06-01";
    private static final int DEFAULT_MAX_TOKENS = 4096;
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {
    };

    private final HttpClient httpClient;
    private final JsonMapper jsonMapper;

    public AnthropicClientService() {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        this.jsonMapper = JsonMapper.builder().build();
    }

    public record AnthropicToolCall(String id, String name, Map<String, Object> input) {
    }

    public record AnthropicTurnResult(
            Map<String, Object> assistantMessage,
            String text,
            List<AnthropicToolCall> toolCalls
    ) {
        public boolean hasToolCalls() {
            return toolCalls != null && !toolCalls.isEmpty();
        }
    }

    public AnthropicTurnResult generateWithTools(
            String baseUrl,
            String apiKey,
            String modelName,
            String systemPrompt,
            List<Map<String, Object>> messages,
            List<Map<String, Object>> tools
    ) {
        return invoke(baseUrl, apiKey, modelName, systemPrompt, messages, tools, false, null);
    }

    public AnthropicTurnResult streamWithTools(
            String baseUrl,
            String apiKey,
            String modelName,
            String systemPrompt,
            List<Map<String, Object>> messages,
            List<Map<String, Object>> tools,
            Consumer<String> onTextChunk
    ) {
        return invoke(baseUrl, apiKey, modelName, systemPrompt, messages, tools, true, onTextChunk);
    }

    private AnthropicTurnResult invoke(
            String baseUrl,
            String apiKey,
            String modelName,
            String systemPrompt,
            List<Map<String, Object>> messages,
            List<Map<String, Object>> tools,
            boolean stream,
            Consumer<String> onTextChunk
    ) {
        String resolvedBase = (baseUrl == null || baseUrl.isBlank()) ? DEFAULT_BASE_URL : baseUrl.trim();
        if (resolvedBase.endsWith("/")) {
            resolvedBase = resolvedBase.substring(0, resolvedBase.length() - 1);
        }
        URI uri = URI.create(resolvedBase + "/v1/messages");

        Map<String, Object> requestBody = new LinkedHashMap<>();
        requestBody.put("model", modelName.trim());
        requestBody.put("max_tokens", DEFAULT_MAX_TOKENS);
        if (systemPrompt != null && !systemPrompt.isBlank()) {
            requestBody.put("system", systemPrompt);
        }
        requestBody.put("messages", messages);
        requestBody.put("stream", stream);
        if (tools != null && !tools.isEmpty()) {
            requestBody.put("tools", tools);
        }

        String jsonBody;
        try {
            jsonBody = jsonMapper.writeValueAsString(requestBody);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to serialize Anthropic request.", ex);
        }

        HttpRequest httpRequest = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(90))
                .header("x-api-key", apiKey == null ? "" : apiKey.trim())
                .header("anthropic-version", ANTHROPIC_VERSION)
                .header("Content-Type", "application/json")
                .header("Accept", stream ? "text/event-stream" : "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                .build();

        if (!stream) {
            return executeNonStreaming(httpRequest);
        }
        return executeStreaming(httpRequest, onTextChunk);
    }

    @SuppressWarnings("unchecked")
    private AnthropicTurnResult executeNonStreaming(HttpRequest request) {
        HttpResponse<String> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Anthropic API request was interrupted.", ex);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to connect to Anthropic API: " + ex.getMessage(), ex);
        }

        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException(
                    "Anthropic API call failed (" + response.statusCode() + "): " + response.body()
            );
        }

        Map<String, Object> body;
        try {
            body = jsonMapper.readValue(response.body(), MAP_TYPE);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to parse Anthropic API response.", ex);
        }

        Object contentObj = body.get("content");
        if (!(contentObj instanceof List<?> contentBlocks)) {
            throw new IllegalStateException("Anthropic API response contained no content blocks.");
        }

        StringBuilder textBuilder = new StringBuilder();
        List<AnthropicToolCall> toolCalls = new ArrayList<>();
        List<Map<String, Object>> savedBlocks = new ArrayList<>();

        for (Object blockObj : contentBlocks) {
            if (!(blockObj instanceof Map<?, ?> rawBlock)) {
                continue;
            }
            Map<String, Object> block = (Map<String, Object>) rawBlock;
            savedBlocks.add(block);
            String type = String.valueOf(block.get("type"));
            if ("text".equals(type) && block.get("text") != null) {
                textBuilder.append(block.get("text"));
            } else if ("tool_use".equals(type)) {
                String id = block.get("id") != null ? String.valueOf(block.get("id")) : "toolu_" + UUID.randomUUID();
                String name = String.valueOf(block.get("name"));
                Map<String, Object> input = block.get("input") instanceof Map<?, ?> inputMap
                        ? (Map<String, Object>) inputMap
                        : Map.of();
                toolCalls.add(new AnthropicToolCall(id, name, input));
            }
        }

        Map<String, Object> assistantMsg = Map.of("role", "assistant", "content", savedBlocks);
        return new AnthropicTurnResult(assistantMsg, textBuilder.toString().trim(), toolCalls);
    }

    @SuppressWarnings("unchecked")
    private AnthropicTurnResult executeStreaming(HttpRequest request, Consumer<String> onTextChunk) {
        HttpResponse<Stream<String>> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofLines());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Anthropic streaming request was interrupted.", ex);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to connect to Anthropic streaming API: " + ex.getMessage(), ex);
        }

        try (Stream<String> lines = response.body()) {
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                String errorBody = lines.collect(Collectors.joining("\n"));
                throw new IllegalStateException(
                        "Anthropic streaming call failed (" + response.statusCode() + "): " + errorBody
                );
            }

            StringBuilder textBuilder = new StringBuilder();
            Map<Integer, BlockAccumulator> blocks = new TreeMap<>(Comparator.naturalOrder());

            lines.forEach(line -> {
                if (line == null || line.isBlank() || !line.startsWith("data:")) {
                    return;
                }
                String payload = line.substring("data:".length()).trim();
                if (payload.isEmpty() || "[DONE]".equals(payload)) {
                    return;
                }

                Map<String, Object> event;
                try {
                    event = jsonMapper.readValue(payload, MAP_TYPE);
                } catch (Exception ex) {
                    return;
                }

                String type = String.valueOf(event.get("type"));
                if ("content_block_start".equals(type)) {
                    int index = event.get("index") instanceof Number n ? n.intValue() : 0;
                    Object cbObj = event.get("content_block");
                    if (cbObj instanceof Map<?, ?> cb) {
                        BlockAccumulator acc = new BlockAccumulator();
                        acc.type = String.valueOf(cb.get("type"));
                        if (cb.get("id") != null) acc.id = String.valueOf(cb.get("id"));
                        if (cb.get("name") != null) acc.name = String.valueOf(cb.get("name"));
                        blocks.put(index, acc);
                    }
                } else if ("content_block_delta".equals(type)) {
                    int index = event.get("index") instanceof Number n ? n.intValue() : 0;
                    BlockAccumulator acc = blocks.get(index);
                    Object deltaObj = event.get("delta");
                    if (acc == null || !(deltaObj instanceof Map<?, ?> delta)) {
                        return;
                    }
                    String deltaType = String.valueOf(delta.get("type"));
                    if ("text_delta".equals(deltaType) && delta.get("text") != null) {
                        String textDelta = String.valueOf(delta.get("text"));
                        acc.text.append(textDelta);
                        textBuilder.append(textDelta);
                        if (onTextChunk != null && !textDelta.isEmpty()) {
                            onTextChunk.accept(textDelta);
                        }
                    } else if ("input_json_delta".equals(deltaType) && delta.get("partial_json") != null) {
                        acc.partialJson.append(delta.get("partial_json"));
                    }
                }
            });

            List<Map<String, Object>> savedBlocks = new ArrayList<>();
            List<AnthropicToolCall> toolCalls = new ArrayList<>();
            for (BlockAccumulator acc : blocks.values()) {
                if ("text".equals(acc.type)) {
                    savedBlocks.add(Map.of("type", "text", "text", acc.text.toString()));
                } else if ("tool_use".equals(acc.type)) {
                    String id = (acc.id != null && !acc.id.isBlank()) ? acc.id : "toolu_" + UUID.randomUUID();
                    Map<String, Object> input = parseJsonMap(acc.partialJson.toString());
                    savedBlocks.add(Map.of(
                            "type", "tool_use",
                            "id", id,
                            "name", acc.name,
                            "input", input
                    ));
                    toolCalls.add(new AnthropicToolCall(id, acc.name, input));
                }
            }

            Map<String, Object> assistantMsg = Map.of("role", "assistant", "content", savedBlocks);
            return new AnthropicTurnResult(assistantMsg, textBuilder.toString().trim(), toolCalls);
        }
    }

    private Map<String, Object> parseJsonMap(String raw) {
        if (raw == null || raw.isBlank()) {
            return Map.of();
        }
        try {
            return jsonMapper.readValue(raw, MAP_TYPE);
        } catch (Exception ex) {
            return Map.of();
        }
    }

    private static final class BlockAccumulator {
        String type;
        String id;
        String name = "";
        final StringBuilder text = new StringBuilder();
        final StringBuilder partialJson = new StringBuilder();
    }
}
