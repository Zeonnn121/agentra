package com.agentra.backend.admin.dto;

import com.agentra.backend.audit.entity.AuditLog;

import java.time.OffsetDateTime;
import java.util.UUID;

public record AuditLogResponse(
        UUID id,
        UUID companyId,
        UUID actorUserId,
        String actorEmail,
        String actorRole,
        String action,
        String resourceType,
        String resourceId,
        String ipAddress,
        String detailsJson,
        OffsetDateTime createdAt
) {
    public static AuditLogResponse from(AuditLog log) {
        return new AuditLogResponse(
                log.getId(),
                log.getCompanyId(),
                log.getActorUserId(),
                log.getActorEmail(),
                log.getActorRole(),
                log.getAction().name(),
                log.getResourceType(),
                log.getResourceId(),
                log.getIpAddress(),
                log.getDetailsJson(),
                log.getCreatedAt()
        );
    }
}
