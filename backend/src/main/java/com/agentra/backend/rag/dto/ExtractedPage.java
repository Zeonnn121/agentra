package com.agentra.backend.rag.dto;

public record ExtractedPage(
        int pageNumber,
        String text
) {
}