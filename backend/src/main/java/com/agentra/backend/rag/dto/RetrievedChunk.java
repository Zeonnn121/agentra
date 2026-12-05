package com.agentra.backend.rag.dto;

import java.util.UUID;

public record RetrievedChunk(
        UUID chunkId,
        UUID documentId,
        String fileName,
        int chunkIndex,
        int pageNumber,
        String content,
        double similarityScore
) {
}