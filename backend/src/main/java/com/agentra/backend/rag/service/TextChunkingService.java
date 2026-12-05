package com.agentra.backend.rag.service;

import com.agentra.backend.rag.dto.ExtractedPage;
import com.agentra.backend.rag.dto.TextChunk;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class TextChunkingService {

    private final int chunkSize;
    private final int chunkOverlap;

    public TextChunkingService(
            @Value("${agentra.rag.chunk-size:1000}") int chunkSize,
            @Value("${agentra.rag.chunk-overlap:200}") int chunkOverlap
    ) {
        if (chunkSize <= 0) {
            throw new IllegalArgumentException("agentra.rag.chunk-size must be positive.");
        }
        if (chunkOverlap < 0 || chunkOverlap >= chunkSize) {
            throw new IllegalArgumentException("agentra.rag.chunk-overlap must be >= 0 and < chunk-size.");
        }
        this.chunkSize = chunkSize;
        this.chunkOverlap = chunkOverlap;
    }

    public List<TextChunk> chunkPages(UUID documentId, List<ExtractedPage> pages) {
        List<TextChunk> chunks = new ArrayList<>();
        int chunkIndex = 0;

        for (ExtractedPage page : pages) {
            String text = page.text();
            if (text == null || text.isBlank()) {
                continue;
            }

            int start = 0;
            int length = text.length();

            while (start < length) {
                int targetEnd = Math.min(start + chunkSize, length);
                int end = (targetEnd == length) ? length : findBestBreakPoint(text, start, targetEnd);

                String content = text.substring(start, end).trim();
                if (!content.isEmpty()) {
                    chunks.add(new TextChunk(
                            documentId,
                            chunkIndex++,
                            page.pageNumber(),
                            content,
                            content.length()
                    ));
                }

                if (end >= length) {
                    break;
                }

                int nextStart = Math.max(end - chunkOverlap, start + 1);
                // Snap nextStart forward to a word boundary so we don't start mid-word
                while (nextStart < end && !Character.isWhitespace(text.charAt(nextStart - 1))) {
                    nextStart++;
                }
                while (nextStart < length && Character.isWhitespace(text.charAt(nextStart))) {
                    nextStart++;
                }

                start = (nextStart <= start) ? end : nextStart;
            }
        }

        return chunks;
    }

    private int findBestBreakPoint(String text, int start, int targetEnd) {
        int minAcceptable = start + (int) ((targetEnd - start) * 0.6);

        // 1. Prefer paragraph break
        int paragraphBreak = text.lastIndexOf("\n\n", targetEnd);
        if (paragraphBreak >= minAcceptable) {
            return paragraphBreak;
        }

        // 2. Prefer sentence boundary (. ! ?) followed by whitespace
        for (int i = targetEnd - 1; i >= minAcceptable; i--) {
            char c = text.charAt(i);
            if ((c == '.' || c == '!' || c == '?')
                    && (i + 1 >= text.length() || Character.isWhitespace(text.charAt(i + 1)))) {
                return i + 1;
            }
        }

        // 3. Prefer newline
        int lineBreak = text.lastIndexOf('\n', targetEnd);
        if (lineBreak >= minAcceptable) {
            return lineBreak;
        }

        // 4. Fallback to whitespace so we don't split a word
        int space = text.lastIndexOf(' ', targetEnd);
        if (space >= minAcceptable) {
            return space;
        }

        return targetEnd;
    }
}