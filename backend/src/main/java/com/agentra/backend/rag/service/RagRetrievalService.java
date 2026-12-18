package com.agentra.backend.rag.service;

import com.agentra.backend.chat.model.AgentExecutionContext;
import com.agentra.backend.embedding.client.GeminiEmbeddingClient;
import com.agentra.backend.rag.dto.RetrievedChunk;
import com.agentra.backend.rag.repository.DocumentChunkRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class RagRetrievalService {

    private final GeminiEmbeddingClient embeddingClient;
    private final DocumentChunkRepository chunkRepository;
    private final int defaultTopK;
    private final double defaultSimilarityThreshold;

    public RagRetrievalService(
            GeminiEmbeddingClient embeddingClient,
            DocumentChunkRepository chunkRepository,
            @Value("${agentra.rag.top-k:5}") int defaultTopK,
            @Value("${agentra.rag.similarity-threshold:0.50}") double defaultSimilarityThreshold
    ) {
        this.embeddingClient = embeddingClient;
        this.chunkRepository = chunkRepository;
        this.defaultTopK = Math.max(1, defaultTopK);
        this.defaultSimilarityThreshold = defaultSimilarityThreshold;
    }

    public List<RetrievedChunk> retrieveRelevantChunks(
            AgentExecutionContext context,
            String decryptedGeminiApiKey,
            String question
    ) {
        return retrieveRelevantChunks(
                context,
                decryptedGeminiApiKey,
                question,
                defaultTopK,
                defaultSimilarityThreshold
        );
    }

    public List<RetrievedChunk> retrieveRelevantChunks(
            AgentExecutionContext context,
            String decryptedGeminiApiKey,
            String question,
            int topK,
            double similarityThreshold
    ) {
        float[] queryVector = embeddingClient.embedQuery(decryptedGeminiApiKey, question);

        // Fetch slightly more candidates than topK so deduplication still leaves up to topK unique chunks
        int fetchLimit = Math.min(topK * 2, 20);
        List<RetrievedChunk> rawMatches = chunkRepository.findHybridChunks(
                context,
                queryVector,
                question,
                fetchLimit,
                similarityThreshold
        );

        return deduplicateChunks(rawMatches, topK);
    }

    private List<RetrievedChunk> deduplicateChunks(List<RetrievedChunk> candidates, int limit) {
        List<RetrievedChunk> unique = new ArrayList<>();
        Set<String> seenNormalizedContent = new HashSet<>();

        for (RetrievedChunk chunk : candidates) {
            String normalized = chunk.content().trim().replaceAll("\\s+", " ").toLowerCase();
            if (seenNormalizedContent.add(normalized)) {
                unique.add(chunk);
                if (unique.size() >= limit) {
                    break;
                }
            }
        }

        return unique;
    }
}