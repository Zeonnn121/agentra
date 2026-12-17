package com.agentra.backend.widget.dto;

public record WidgetConfigResponse(
        String agentName,
        boolean active,
        String authMode,
        String googleClientId
) {
}