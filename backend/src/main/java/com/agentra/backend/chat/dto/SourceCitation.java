package com.agentra.backend.chat.dto;

import java.util.UUID;

public record SourceCitation(
        UUID documentId,
        String fileName,
        int pageNumber,
        double similarityScore
) {
}