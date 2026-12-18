package com.agentra.backend.chat.service;

import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.stream.Stream;

@Service
public class GeminiClientService {

    private static final String DEFAULT_MODEL = "gemini-3.5-flash-lite";
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {
    };

    private final RestClient restClient;
    private final HttpClient streamingHttpClient;
    private final JsonMapper jsonMapper;

    public GeminiClientService() {
        this.restClient = RestClient.builder()
                .baseUrl("https://generativelanguage.googleapis.com")
                .build();
        this.streamingHttpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        this.jsonMapper = JsonMapper.builder().build();
    }

    public record GeminiFunctionCall(String name, Map<String, Object> args) {
    }

    public record GeminiTurnResult(
            Map<String, Object> modelContent,
            String text,
            List<GeminiFunctionCall> functionCalls
    ) {
        public boolean hasFunctionCalls() {
            return functionCalls != null && !functionCalls.isEmpty();
        }
    }

    public String generateReply(String apiKey, String modelName, String systemPrompt, String userMessage) {
        List<Map<String, Object>> contents = List.of(
                Map.of(
                        "role", "user",
                        "parts", List.of(Map.of("text", userMessage))
                )
        );
        GeminiTurnResult result = generateWithTools(apiKey, modelName, systemPrompt, contents, List.of());
        if (result.text() == null || result.text().isBlank()) {
            throw new IllegalStateException("Gemini API response contained no text.");
        }
        return result.text();
    }

    @SuppressWarnings("unchecked")
    public GeminiTurnResult generateWithTools(
            String apiKey,
            String modelName,
            String systemPrompt,
            List<Map<String, Object>> contents,
            List<Map<String, Object>> functionDeclarations
    ) {
        String resolvedModel = (modelName == null || modelName.isBlank() || "default".equalsIgnoreCase(modelName.trim()))
                ? DEFAULT_MODEL
                : modelName.trim();

        Map<String, Object> requestBody = new LinkedHashMap<>();
        requestBody.put("systemInstruction", Map.of(
                "parts", List.of(Map.of("text", systemPrompt))
        ));
        requestBody.put("contents", contents);

        if (functionDeclarations != null && !functionDeclarations.isEmpty()) {
            requestBody.put("tools", List.of(
                    Map.of("functionDeclarations", functionDeclarations)
            ));
        }

        try {
            Map<String, Object> response = restClient.post()
                    .uri("/v1beta/models/{model}:generateContent", resolvedModel)
                    .header("x-goog-api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(requestBody)
                    .retrieve()
                    .body(Map.class);

            return parseTurnResult(response);
        } catch (RestClientResponseException ex) {
            throw new IllegalStateException(
                    "Gemini API call failed (" + ex.getStatusCode() + "): " + ex.getResponseBodyAsString(),
                    ex
            );
        }
    }

    @SuppressWarnings("unchecked")
    public GeminiTurnResult streamWithTools(
            String apiKey,
            String modelName,
            String systemPrompt,
            List<Map<String, Object>> contents,
            List<Map<String, Object>> functionDeclarations,
            Consumer<String> onTextChunk
    ) {
        String resolvedModel = (modelName == null || modelName.isBlank() || "default".equalsIgnoreCase(modelName.trim()))
                ? DEFAULT_MODEL
                : modelName.trim();

        Map<String, Object> requestBody = new LinkedHashMap<>();
        requestBody.put("systemInstruction", Map.of(
                "parts", List.of(Map.of("text", systemPrompt))
        ));
        requestBody.put("contents", contents);

        if (functionDeclarations != null && !functionDeclarations.isEmpty()) {
            requestBody.put("tools", List.of(
                    Map.of("functionDeclarations", functionDeclarations)
            ));
        }

        String jsonBody;
        try {
            jsonBody = jsonMapper.writeValueAsString(requestBody);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to serialize Gemini streaming request.", ex);
        }

        String encodedModel = URLEncoder.encode(resolvedModel, StandardCharsets.UTF_8);
        URI uri = URI.create("https://generativelanguage.googleapis.com/v1beta/models/"
                + encodedModel + ":streamGenerateContent?alt=sse");

        HttpRequest httpRequest = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(90))
                .header("x-goog-api-key", apiKey)
                .header("Content-Type", "application/json")
                .header("Accept", "text/event-stream")
                .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                .build();

        HttpResponse<Stream<String>> response;
        try {
            response = streamingHttpClient.send(httpRequest, HttpResponse.BodyHandlers.ofLines());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Gemini streaming request was interrupted.", ex);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to connect to Gemini streaming API: " + ex.getMessage(), ex);
        }

        try (Stream<String> lines = response.body()) {
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                String errorBody = lines.collect(java.util.stream.Collectors.joining("\n"));
                throw new IllegalStateException(
                        "Gemini API streaming call failed (" + response.statusCode() + "): " + errorBody
                );
            }

            List<Map<String, Object>> accumulatedParts = new ArrayList<>();
            StringBuilder textBuilder = new StringBuilder();
            List<GeminiFunctionCall> functionCalls = new ArrayList<>();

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
                    throw new IllegalStateException("Failed to parse Gemini SSE chunk.", ex);
                }

                Object candidatesObj = chunk.get("candidates");
                if (!(candidatesObj instanceof List<?> candidates) || candidates.isEmpty()) {
                    return;
                }

                Object firstObj = candidates.get(0);
                if (!(firstObj instanceof Map<?, ?> firstCandidate)) {
                    return;
                }

                Object contentObj = firstCandidate.get("content");
                if (!(contentObj instanceof Map<?, ?> contentMap)) {
                    return;
                }

                Object partsObj = contentMap.get("parts");
                if (!(partsObj instanceof List<?> partsList)) {
                    return;
                }

                for (Object partObj : partsList) {
                    if (!(partObj instanceof Map<?, ?> rawPart)) {
                        continue;
                    }
                    Map<String, Object> part = (Map<String, Object>) rawPart;
                    accumulatedParts.add(part);

                    Object fcObj = part.get("functionCall");
                    if (fcObj instanceof Map<?, ?> fcMap) {
                        String name = String.valueOf(fcMap.get("name"));
                        Object argsObj = fcMap.get("args");
                        Map<String, Object> args = (argsObj instanceof Map<?, ?>)
                                ? (Map<String, Object>) argsObj
                                : Map.of();
                        functionCalls.add(new GeminiFunctionCall(name, args));
                    }

                    if (!Boolean.TRUE.equals(part.get("thought"))) {
                        Object textObj = part.get("text");
                        if (textObj != null) {
                            String delta = textObj.toString();
                            if (!delta.isEmpty()) {
                                textBuilder.append(delta);
                                if (onTextChunk != null) {
                                    onTextChunk.accept(delta);
                                }
                            }
                        }
                    }
                }
            });

            Map<String, Object> modelContent = Map.of(
                    "role", "model",
                    "parts", accumulatedParts
            );
            return new GeminiTurnResult(modelContent, textBuilder.toString().trim(), functionCalls);
        }
    }

    @SuppressWarnings("unchecked")
    private GeminiTurnResult parseTurnResult(Map<String, Object> response) {
        if (response == null) {
            throw new IllegalStateException("Empty response received from Gemini API.");
        }

        Object candidatesObj = response.get("candidates");
        if (!(candidatesObj instanceof List<?> candidates) || candidates.isEmpty()) {
            throw new IllegalStateException("Gemini API returned no candidates.");
        }

        Map<String, Object> firstCandidate = (Map<String, Object>) candidates.get(0);
        Map<String, Object> content = (Map<String, Object>) firstCandidate.get("content");
        if (content == null) {
            throw new IllegalStateException("Gemini API candidate contained no content.");
        }

        List<Map<String, Object>> parts = (List<Map<String, Object>>) content.get("parts");
        if (parts == null || parts.isEmpty()) {
            throw new IllegalStateException("Gemini API response contained no parts.");
        }

        StringBuilder textBuilder = new StringBuilder();
        List<GeminiFunctionCall> functionCalls = new ArrayList<>();

        for (Map<String, Object> part : parts) {
            if (Boolean.TRUE.equals(part.get("thought"))) {
                continue;
            }

            Object fcObj = part.get("functionCall");
            if (fcObj instanceof Map<?, ?> fcMap) {
                String name = String.valueOf(fcMap.get("name"));
                Object argsObj = fcMap.get("args");
                Map<String, Object> args = (argsObj instanceof Map<?, ?>)
                        ? (Map<String, Object>) argsObj
                        : Map.of();
                functionCalls.add(new GeminiFunctionCall(name, args));
            }

            Object textObj = part.get("text");
            if (textObj != null) {
                if (!textBuilder.isEmpty()) {
                    textBuilder.append("\n");
                }
                textBuilder.append(textObj.toString());
            }
        }

        return new GeminiTurnResult(content, textBuilder.toString().trim(), functionCalls);
    }
}