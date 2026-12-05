package com.agentra.backend.rag.dto;

import java.util.UUID;

public record TextChunk(
        UUID documentId,
        int chunkIndex,
        int pageNumber,
        String content,
        int charCount
) {
}