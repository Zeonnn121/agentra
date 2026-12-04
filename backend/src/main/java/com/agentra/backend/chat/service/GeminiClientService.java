package com.agentra.backend.chat.service;

import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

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

    @SuppressWarnings("unchecked")
    public String generateReply(String apiKey, String modelName, String systemPrompt, String userMessage) {
        String resolvedModel = (modelName == null || modelName.isBlank() || "default".equalsIgnoreCase(modelName.trim()))
                ? DEFAULT_MODEL
                : modelName.trim();

        Map<String, Object> requestBody = Map.of(
                "systemInstruction", Map.of(
                        "parts", List.of(Map.of("text", systemPrompt))
                ),
                "contents", List.of(
                        Map.of(
                                "role", "user",
                                "parts", List.of(Map.of("text", userMessage))
                        )
                )
        );

        try {
            Map<String, Object> response = restClient.post()
                    .uri("/v1beta/models/{model}:generateContent", resolvedModel)
                    .header("x-goog-api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(requestBody)
                    .retrieve()
                    .body(Map.class);

            return extractTextFromResponse(response);
        } catch (RestClientResponseException ex) {
            throw new IllegalStateException(
                    "Gemini API call failed (" + ex.getStatusCode() + "): " + ex.getResponseBodyAsString(),
                    ex
            );
        }
    }

    @SuppressWarnings("unchecked")
    private String extractTextFromResponse(Map<String, Object> response) {
        if (response == null) {
            throw new IllegalStateException("Empty response received from Gemini API.");
        }

        Object candidatesObj = response.get("candidates");
        if (!(candidatesObj instanceof List<?>)) {
            throw new IllegalStateException("Gemini API returned no candidates.");
        }

        List<?> candidates = (List<?>) candidatesObj;
        if (candidates.isEmpty()) {
            throw new IllegalStateException("Gemini API returned an empty candidates list.");
        }

        Map<String, Object> firstCandidate = (Map<String, Object>) candidates.get(0);
        Map<String, Object> content = (Map<String, Object>) firstCandidate.get("content");
        if (content == null) {
            throw new IllegalStateException("Gemini API candidate contained no content.");
        }

        List<Map<String, Object>> parts = (List<Map<String, Object>>) content.get("parts");
        if (parts == null || parts.isEmpty() || parts.get(0).get("text") == null) {
            throw new IllegalStateException("Gemini API response contained no text.");
        }

        return parts.get(0).get("text").toString();
    }
}