package com.agentra.backend.tool;

import com.agentra.backend.chat.dto.SourceCitation;

import java.util.List;
import java.util.Map;

public record ToolExecutionResult(
        Map<String, Object> payload,
        List<SourceCitation> citations
) {
    public static ToolExecutionResult of(Map<String, Object> payload) {
        return new ToolExecutionResult(payload, List.of());
    }

    public static ToolExecutionResult withCitations(Map<String, Object> payload, List<SourceCitation> citations) {
        return new ToolExecutionResult(payload, citations == null ? List.of() : List.copyOf(citations));
    }
}