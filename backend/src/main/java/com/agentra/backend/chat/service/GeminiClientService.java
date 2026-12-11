package com.agentra.backend.chat.service;

import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class GeminiClientService {

    private static final String DEFAULT_MODEL = "gemini-3.5-flash-lite";

    private final RestClient restClient;

    public GeminiClientService() {
        this.restClient = RestClient.builder()
                .baseUrl("https://generativelanguage.googleapis.com")
                .build();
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