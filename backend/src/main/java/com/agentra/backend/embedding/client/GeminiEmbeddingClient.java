package com.agentra.backend.embedding.client;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Component
public class GeminiEmbeddingClient {

    private static final Logger log = LoggerFactory.getLogger(GeminiEmbeddingClient.class);
    private static final int MAX_RETRIES = 3;

    private final RestClient restClient;
    private final String embeddingModel;
    private final int outputDimensions;
    private final int batchSize;

    public GeminiEmbeddingClient(
            @Value("${agentra.rag.embedding-model:gemini-embedding-001}") String embeddingModel,
            @Value("${agentra.rag.embedding-dimensions:768}") int outputDimensions,
            @Value("${agentra.rag.embedding-batch-size:50}") int batchSize
    ) {
        this.restClient = RestClient.builder()
                .baseUrl("https://generativelanguage.googleapis.com")
                .build();
        this.embeddingModel = embeddingModel.trim();
        this.outputDimensions = outputDimensions;
        this.batchSize = Math.max(1, Math.min(batchSize, 100));
    }

    public List<float[]> embedDocuments(String apiKey, List<String> texts) {
        if (texts == null || texts.isEmpty()) {
            return List.of();
        }

        List<float[]> allEmbeddings = new ArrayList<>(texts.size());

        for (int start = 0; start < texts.size(); start += batchSize) {
            int end = Math.min(start + batchSize, texts.size());
            List<String> batch = texts.subList(start, end);
            allEmbeddings.addAll(embedDocumentBatchWithRetry(apiKey, batch));
        }

        return allEmbeddings;
    }

    public float[] embedQuery(String apiKey, String queryText) {
        if (queryText == null || queryText.isBlank()) {
            throw new IllegalArgumentException("Query text must not be empty.");
        }

        Map<String, Object> requestBody = Map.of(
                "model", "models/" + embeddingModel,
                "content", Map.of("parts", List.of(Map.of("text", queryText.trim()))),
                "taskType", "RETRIEVAL_QUERY",
                "outputDimensionality", outputDimensions
        );

        Map<String, Object> response = executeWithRetry(
                "/v1beta/models/{model}:embedContent",
                apiKey,
                requestBody
        );

        Object embeddingObj = response.get("embedding");
        if (!(embeddingObj instanceof Map<?, ?> embeddingMap)) {
            throw new IllegalStateException("Gemini embedContent response missing 'embedding' field.");
        }

        return parseAndNormalizeVector(embeddingMap.get("values"));
    }

    @SuppressWarnings("unchecked")
    private List<float[]> embedDocumentBatchWithRetry(String apiKey, List<String> batch) {
        List<Map<String, Object>> requests = new ArrayList<>(batch.size());
        String fullModelName = "models/" + embeddingModel;

        for (String text : batch) {
            requests.add(Map.of(
                    "model", fullModelName,
                    "content", Map.of("parts", List.of(Map.of("text", text))),
                    "taskType", "RETRIEVAL_DOCUMENT",
                    "outputDimensionality", outputDimensions
            ));
        }

        Map<String, Object> requestBody = Map.of("requests", requests);

        Map<String, Object> response = executeWithRetry(
                "/v1beta/models/{model}:batchEmbedContents",
                apiKey,
                requestBody
        );

        Object embeddingsObj = response.get("embeddings");
        if (!(embeddingsObj instanceof List<?> rawEmbeddings) || rawEmbeddings.size() != batch.size()) {
            throw new IllegalStateException(
                    "Gemini batchEmbedContents returned unexpected embedding count. Expected " + batch.size()
            );
        }

        List<float[]> vectors = new ArrayList<>(batch.size());
        for (Object item : rawEmbeddings) {
            Map<String, Object> embeddingMap = (Map<String, Object>) item;
            vectors.add(parseAndNormalizeVector(embeddingMap.get("values")));
        }

        return vectors;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> executeWithRetry(String uriTemplate, String apiKey, Map<String, Object> body) {
        long backoffMs = 1000L;

        for (int attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
                Map<String, Object> response = restClient.post()
                        .uri(uriTemplate, embeddingModel)
                        .header("x-goog-api-key", apiKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(body)
                        .retrieve()
                        .body(Map.class);

                if (response == null) {
                    throw new IllegalStateException("Empty response received from Gemini Embedding API.");
                }
                return response;
            } catch (RestClientResponseException ex) {
                int status = ex.getStatusCode().value();
                boolean retryable = (status == 429 || status >= 500);

                if (retryable && attempt < MAX_RETRIES) {
                    log.warn("Gemini Embedding API returned HTTP {}. Retrying attempt {}/{} in {} ms...",
                            status, attempt + 1, MAX_RETRIES, backoffMs);
                    sleepQuietly(backoffMs);
                    backoffMs *= 2;
                    continue;
                }

                throw new IllegalStateException(
                        "Gemini Embedding API failed (" + ex.getStatusCode() + "): " + ex.getResponseBodyAsString(),
                        ex
                );
            }
        }

        throw new IllegalStateException("Gemini Embedding API failed after " + MAX_RETRIES + " attempts.");
    }

    private float[] parseAndNormalizeVector(Object valuesObj) {
        if (!(valuesObj instanceof List<?> valuesList) || valuesList.size() != outputDimensions) {
            int actual = (valuesObj instanceof List<?> l) ? l.size() : -1;
            throw new IllegalStateException(
                    "Embedding dimension mismatch. Expected " + outputDimensions + ", received " + actual
            );
        }

        float[] vector = new float[outputDimensions];
        double sumSquares = 0.0;

        for (int i = 0; i < outputDimensions; i++) {
            float val = ((Number) valuesList.get(i)).floatValue();
            vector[i] = val;
            sumSquares += (double) val * val;
        }

        double norm = Math.sqrt(sumSquares);
        if (norm > 0.0) {
            for (int i = 0; i < outputDimensions; i++) {
                vector[i] = (float) (vector[i] / norm);
            }
        }

        return vector;
    }

    private void sleepQuietly(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Embedding retry interrupted.", ex);
        }
    }
}