package com.agentra.backend.admin.service;

import com.agentra.backend.admin.dto.AdminAnalyticsResponse;
import com.agentra.backend.admin.dto.AdminAnalyticsResponse.DailyVolumePoint;
import com.agentra.backend.admin.dto.AdminAnalyticsResponse.TopCitedDocument;
import com.agentra.backend.admin.dto.AuditLogPageResponse;
import com.agentra.backend.admin.dto.AuditLogResponse;
import com.agentra.backend.audit.entity.AuditAction;
import com.agentra.backend.audit.entity.AuditLog;
import com.agentra.backend.audit.repository.AuditLogRepository;
import com.agentra.backend.chat.dto.SourceCitation;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AdminAnalyticsService {

    private static final TypeReference<List<SourceCitation>> SOURCE_LIST_TYPE = new TypeReference<>() {
    };

    private final JdbcTemplate jdbcTemplate;
    private final AuditLogRepository auditLogRepository;
    private final JsonMapper jsonMapper;

    public AdminAnalyticsService(JdbcTemplate jdbcTemplate, AuditLogRepository auditLogRepository) {
        this.jdbcTemplate = jdbcTemplate;
        this.auditLogRepository = auditLogRepository;
        this.jsonMapper = JsonMapper.builder().build();
    }

    @Transactional(readOnly = true)
    public AdminAnalyticsResponse getAnalytics(UUID companyId, int requestedDays) {
        int days = Math.min(90, Math.max(1, requestedDays));
        OffsetDateTime since = OffsetDateTime.now(ZoneOffset.UTC).minusDays(days);
        Timestamp sinceTs = Timestamp.from(since.toInstant());

        Long totalSessions = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM chat_sessions WHERE company_id = ? AND created_at >= ?",
                Long.class,
                companyId,
                sinceTs
        );

        Map<String, Object> msgAgg = jdbcTemplate.queryForMap(
                """
                SELECT
                    COUNT(*) AS total_messages,
                    COALESCE(SUM(prompt_tokens), 0) AS total_prompt_tokens,
                    COALESCE(SUM(completion_tokens), 0) AS total_completion_tokens,
                    COALESCE(SUM(total_tokens), 0) AS total_tokens,
                    COALESCE(AVG(latency_ms), 0.0) AS avg_latency_ms,
                    COALESCE(SUM(CASE WHEN feedback = 'UP' THEN 1 ELSE 0 END), 0) AS thumbs_up,
                    COALESCE(SUM(CASE WHEN feedback = 'DOWN' THEN 1 ELSE 0 END), 0) AS thumbs_down
                FROM chat_messages
                WHERE company_id = ?
                  AND role = 'ASSISTANT'
                  AND created_at >= ?
                """,
                companyId,
                sinceTs
        );

        long totalMessages = numberAsLong(msgAgg.get("total_messages"));
        long totalPromptTokens = numberAsLong(msgAgg.get("total_prompt_tokens"));
        long totalCompletionTokens = numberAsLong(msgAgg.get("total_completion_tokens"));
        long totalTokens = numberAsLong(msgAgg.get("total_tokens"));
        double avgLatencyMs = Math.round(numberAsDouble(msgAgg.get("avg_latency_ms")) * 100.0) / 100.0;
        long thumbsUpCount = numberAsLong(msgAgg.get("thumbs_up"));
        long thumbsDownCount = numberAsLong(msgAgg.get("thumbs_down"));
        long totalVotes = thumbsUpCount + thumbsDownCount;
        Double thumbsUpRate = totalVotes == 0
                ? null
                : Math.round((thumbsUpCount * 10000.0) / totalVotes) / 100.0;

        List<DailyVolumePoint> dailyVolume = jdbcTemplate.query(
                """
                SELECT
                    TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day_key,
                    COUNT(*) AS message_count,
                    COALESCE(SUM(total_tokens), 0) AS total_tokens
                FROM chat_messages
                WHERE company_id = ?
                  AND role = 'ASSISTANT'
                  AND created_at >= ?
                GROUP BY day_key
                ORDER BY day_key ASC
                """,
                (rs, rowNum) -> new DailyVolumePoint(
                        rs.getString("day_key"),
                        rs.getLong("message_count"),
                        rs.getLong("total_tokens")
                ),
                companyId,
                sinceTs
        );

        List<TopCitedDocument> topCitedDocuments = computeTopCitedDocuments(companyId, sinceTs);

        return new AdminAnalyticsResponse(
                days,
                totalSessions != null ? totalSessions : 0L,
                totalMessages,
                totalPromptTokens,
                totalCompletionTokens,
                totalTokens,
                avgLatencyMs,
                thumbsUpCount,
                thumbsDownCount,
                thumbsUpRate,
                dailyVolume,
                topCitedDocuments
        );
    }

    @Transactional(readOnly = true)
    public AuditLogPageResponse getAuditLogs(UUID companyId, String actionFilter, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        PageRequest pageable = PageRequest.of(safePage, safeSize);

        Page<AuditLog> result;
        if (actionFilter != null && !actionFilter.isBlank()) {
            AuditAction parsedAction;
            try {
                parsedAction = AuditAction.valueOf(actionFilter.trim().toUpperCase());
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException("Invalid audit action filter: " + actionFilter);
            }
            result = auditLogRepository.findAllByCompanyIdAndActionOrderByCreatedAtDesc(
                    companyId,
                    parsedAction,
                    pageable
            );
        } else {
            result = auditLogRepository.findAllByCompanyIdOrderByCreatedAtDesc(companyId, pageable);
        }

        List<AuditLogResponse> content = result.getContent().stream()
                .map(AuditLogResponse::from)
                .toList();

        return new AuditLogPageResponse(
                content,
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages()
        );
    }

    private List<TopCitedDocument> computeTopCitedDocuments(UUID companyId, Timestamp sinceTs) {
        List<String> sourceBlobs = jdbcTemplate.queryForList(
                """
                SELECT sources_json
                FROM chat_messages
                WHERE company_id = ?
                  AND role = 'ASSISTANT'
                  AND created_at >= ?
                  AND sources_json IS NOT NULL
                """,
                String.class,
                companyId,
                sinceTs
        );

        Map<UUID, CitationCounter> counts = new HashMap<>();
        for (String json : sourceBlobs) {
            if (json == null || json.isBlank()) {
                continue;
            }
            try {
                List<SourceCitation> citations = jsonMapper.readValue(json, SOURCE_LIST_TYPE);
                if (citations == null) {
                    continue;
                }
                for (SourceCitation citation : citations) {
                    if (citation.documentId() == null) {
                        continue;
                    }
                    counts.compute(citation.documentId(), (id, existing) -> {
                        if (existing == null) {
                            return new CitationCounter(id, citation.fileName(), 1L);
                        }
                        return new CitationCounter(id, existing.fileName, existing.count + 1L);
                    });
                }
            } catch (Exception ignored) {
            }
        }

        return counts.values().stream()
                .sorted(Comparator.comparingLong(CitationCounter::count).reversed())
                .limit(5)
                .map(c -> new TopCitedDocument(c.documentId, c.fileName, c.count))
                .toList();
    }

    private long numberAsLong(Object value) {
        return value instanceof Number n ? n.longValue() : 0L;
    }

    private double numberAsDouble(Object value) {
        return value instanceof Number n ? n.doubleValue() : 0.0;
    }

    private record CitationCounter(UUID documentId, String fileName, long count) {
    }
}
