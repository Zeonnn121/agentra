package com.agentra.backend.admin.dto;

import java.util.List;
import java.util.UUID;

public record AdminAnalyticsResponse(
        int days,
        long totalSessions,
        long totalMessages,
        long totalPromptTokens,
        long totalCompletionTokens,
        long totalTokens,
        double avgLatencyMs,
        long thumbsUpCount,
        long thumbsDownCount,
        Double thumbsUpRate,
        List<DailyVolumePoint> dailyVolume,
        List<TopCitedDocument> topCitedDocuments
) {
    public record DailyVolumePoint(
            String date,
            long messageCount,
            long totalTokens
    ) {
    }

    public record TopCitedDocument(
            UUID documentId,
            String fileName,
            long citationCount
    ) {
    }
}
