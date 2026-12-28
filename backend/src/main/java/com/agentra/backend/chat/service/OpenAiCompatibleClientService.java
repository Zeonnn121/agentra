package com.agentra.backend.chat.service;

import org.springframework.stereotype.Service;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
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
public class OpenAiCompatibleClientService {

    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {
    };

    private final HttpClient httpClient;
    private final JsonMapper jsonMapper;

    public OpenAiCompatibleClientService() {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        this.jsonMapper = JsonMapper.builder().build();
    }

    public record OpenAiToolCall(String id, String name, Map<String, Object> args, String rawArgsJson) {
    }

    public record OpenAiTurnResult(
            Map<String, Object> assistantMessage,
            String text,
            List<OpenAiToolCall> toolCalls
    ) {
        public boolean hasToolCalls() {
            return toolCalls != null && !toolCalls.isEmpty();
        }
    }

    public OpenAiTurnResult generateWithTools(
            String baseUrl,
            String apiKey,
            String modelName,
            String systemPrompt,
            List<Map<String, Object>> messages,
            List<Map<String, Object>> tools
    ) {
        return invoke(baseUrl, apiKey, modelName, systemPrompt, messages, tools, false, null);
    }

    public OpenAiTurnResult streamWithTools(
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

    @SuppressWarnings("unchecked")
    private OpenAiTurnResult invoke(
            String baseUrl,
            String apiKey,
            String modelName,
            String systemPrompt,
            List<Map<String, Object>> messages,
            List<Map<String, Object>> tools,
            boolean stream,
            Consumer<String> onTextChunk
    ) {
        if (baseUrl == null || baseUrl.isBlank()) {
            throw new IllegalStateException("Base URL is required for OpenAI-compatible provider.");
        }
        String normalizedBase = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        URI uri = URI.create(normalizedBase + "/chat/completions");

        List<Map<String, Object>> fullMessages = new ArrayList<>();
        if (systemPrompt != null && !systemPrompt.isBlank()) {
            fullMessages.add(Map.of("role", "system", "content", systemPrompt));
        }
        fullMessages.addAll(messages);

        Map<String, Object> requestBody = new LinkedHashMap<>();
        requestBody.put("model", modelName.trim());
        requestBody.put("messages", fullMessages);
        requestBody.put("stream", stream);
        if (tools != null && !tools.isEmpty()) {
            requestBody.put("tools", tools);
        }

        String jsonBody;
        try {
            jsonBody = jsonMapper.writeValueAsString(requestBody);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to serialize OpenAI-compatible chat request.", ex);
        }

        HttpRequest.Builder reqBuilder = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(90))
                .header("Content-Type", "application/json")
                .header("Accept", stream ? "text/event-stream" : "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(jsonBody, java.nio.charset.StandardCharsets.UTF_8));

        if (apiKey != null && !apiKey.isBlank()) {
            reqBuilder.header("Authorization", "Bearer " + apiKey.trim());
        }

        if (!stream) {
            return executeNonStreaming(reqBuilder.build());
        }
        return executeStreaming(reqBuilder.build(), onTextChunk);
    }

    @SuppressWarnings("unchecked")
    private OpenAiTurnResult executeNonStreaming(HttpRequest request) {
        HttpResponse<String> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("AI API request was interrupted.", ex);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to connect to AI API: " + ex.getMessage(), ex);
        }

        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException(
                    "AI API call failed (" + response.statusCode() + "): " + response.body()
            );
        }

        Map<String, Object> body;
        try {
            body = jsonMapper.readValue(response.body(), MAP_TYPE);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to parse AI API response.", ex);
        }

        Object choicesObj = body.get("choices");
        if (!(choicesObj instanceof List<?> choices) || choices.isEmpty()) {
            throw new IllegalStateException("AI API response contained no choices.");
        }

        Map<String, Object> firstChoice = (Map<String, Object>) choices.get(0);
        Map<String, Object> message = (Map<String, Object>) firstChoice.get("message");
        if (message == null) {
            throw new IllegalStateException("AI API choice contained no message.");
        }

        String text = extractTextContent(message.get("content"));
        List<OpenAiToolCall> toolCalls = new ArrayList<>();
        Object toolCallsObj = message.get("tool_calls");
        if (toolCallsObj instanceof List<?> tcList) {
            for (Object item : tcList) {
                if (!(item instanceof Map<?, ?> tcMap)) {
                    continue;
                }
                String id = tcMap.get("id") != null ? String.valueOf(tcMap.get("id")) : "call_" + UUID.randomUUID();
                Object fnObj = tcMap.get("function");
                if (!(fnObj instanceof Map<?, ?> fnMap)) {
                    continue;
                }
                String name = String.valueOf(fnMap.get("name"));
                String rawArgs = fnMap.get("arguments") != null ? String.valueOf(fnMap.get("arguments")) : "{}";
                toolCalls.add(new OpenAiToolCall(id, name, parseJsonArgs(rawArgs), rawArgs));
            }
        }

        Map<String, Object> assistantMsg = buildAssistantMessage(text, toolCalls);
        return new OpenAiTurnResult(assistantMsg, text.trim(), toolCalls);
    }

    @SuppressWarnings("unchecked")
    private OpenAiTurnResult executeStreaming(HttpRequest request, Consumer<String> onTextChunk) {
        HttpResponse<Stream<String>> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofLines());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("AI streaming request was interrupted.", ex);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to connect to AI streaming API: " + ex.getMessage(), ex);
        }

        try (Stream<String> lines = response.body()) {
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                String errorBody = lines.collect(Collectors.joining("\n"));
                throw new IllegalStateException(
                        "AI API streaming call failed (" + response.statusCode() + "): " + errorBody
                );
            }

            StringBuilder textBuilder = new StringBuilder();
            Map<Integer, ToolCallAccumulator> accumulators = new TreeMap<>(Comparator.naturalOrder());

            lines.forEach(line -> {
                if (line == null || line.isBlank() || !line.startsWith("data:")) {
                    return;
                }
                String payload = line.substring("data:".length()).trim();
                if (payload.isEmpty() || "[DONE]".equals(payload)) {
                    return;
                }

                Map<String, Object> chunk;
                try {
                    chunk = jsonMapper.readValue(payload, MAP_TYPE);
                } catch (Exception ex) {
                    return;
                }

                Object choicesObj = chunk.get("choices");
                if (!(choicesObj instanceof List<?> choices) || choices.isEmpty()) {
                    return;
                }
                Object firstObj = choices.get(0);
                if (!(firstObj instanceof Map<?, ?> firstChoice)) {
                    return;
                }
                Object deltaObj = firstChoice.get("delta");
                if (!(deltaObj instanceof Map<?, ?> delta)) {
                    return;
                }

                String textDelta = extractTextContent(delta.get("content"));
                if (!textDelta.isEmpty()) {
                    textBuilder.append(textDelta);
                    if (onTextChunk != null) {
                        onTextChunk.accept(textDelta);
                    }
                }

                Object tcObj = delta.get("tool_calls");
                if (tcObj instanceof List<?> tcList) {
                    for (Object item : tcList) {
                        if (!(item instanceof Map<?, ?> tcMap)) {
                            continue;
                        }
                        int index = tcMap.get("index") instanceof Number n ? n.intValue() : 0;
                        ToolCallAccumulator acc = accumulators.computeIfAbsent(index, k -> new ToolCallAccumulator());
                        if (tcMap.get("id") != null && !String.valueOf(tcMap.get("id")).isBlank()) {
                            acc.id = String.valueOf(tcMap.get("id"));
                        }
                        Object fnObj = tcMap.get("function");
                        if (fnObj instanceof Map<?, ?> fnMap) {
                            if (fnMap.get("name") != null) {
                                acc.name.append(fnMap.get("name"));
                            }
                            if (fnMap.get("arguments") != null) {
                                acc.args.append(fnMap.get("arguments"));
                            }
                        }
                    }
                }
            });

            List<OpenAiToolCall> toolCalls = new ArrayList<>();
            for (ToolCallAccumulator acc : accumulators.values()) {
                String id = (acc.id != null && !acc.id.isBlank()) ? acc.id : "call_" + UUID.randomUUID();
                String name = acc.name.toString();
                String rawArgs = acc.args.isEmpty() ? "{}" : acc.args.toString();
                if (!name.isBlank()) {
                    toolCalls.add(new OpenAiToolCall(id, name, parseJsonArgs(rawArgs), rawArgs));
                }
            }

            String text = textBuilder.toString();
            Map<String, Object> assistantMsg = buildAssistantMessage(text, toolCalls);
            return new OpenAiTurnResult(assistantMsg, text.trim(), toolCalls);
        }
    }

    private Map<String, Object> buildAssistantMessage(String text, List<OpenAiToolCall> toolCalls) {
        Map<String, Object> msg = new LinkedHashMap<>();
        msg.put("role", "assistant");
        if (!toolCalls.isEmpty()) {
            msg.put("content", text.isEmpty() ? null : text);
            List<Map<String, Object>> serializedCalls = new ArrayList<>();
            for (OpenAiToolCall call : toolCalls) {
                Map<String, Object> tc = new LinkedHashMap<>();
                tc.put("id", call.id());
                tc.put("type", "function");
                tc.put("function", Map.of(
                        "name", call.name(),
                        "arguments", call.rawArgsJson() == null ? "{}" : call.rawArgsJson()
                ));
                serializedCalls.add(tc);
            }
            msg.put("tool_calls", serializedCalls);
        } else {
            msg.put("content", text);
        }
        return msg;
    }

    private String extractTextContent(Object contentObj) {
        if (contentObj == null) {
            return "";
        }
        if (contentObj instanceof String str) {
            return str;
        }
        return "";
    }

    private Map<String, Object> parseJsonArgs(String rawArgs) {
        if (rawArgs == null || rawArgs.isBlank()) {
            return Map.of();
        }
        try {
            return jsonMapper.readValue(rawArgs, MAP_TYPE);
        } catch (Exception ex) {
            return Map.of();
        }
    }

    private static final class ToolCallAccumulator {
        String id;
        final StringBuilder name = new StringBuilder();
        final StringBuilder args = new StringBuilder();
    }
}
