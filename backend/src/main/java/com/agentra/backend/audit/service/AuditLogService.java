package com.agentra.backend.audit.service;

import com.agentra.backend.audit.entity.AuditAction;
import com.agentra.backend.audit.entity.AuditLog;
import com.agentra.backend.audit.repository.AuditLogRepository;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;
import java.util.UUID;

@Service
public class AuditLogService {

    private static final Logger log = LoggerFactory.getLogger(AuditLogService.class);

    private final AuditLogRepository auditLogRepository;
    private final JsonMapper jsonMapper;

    public AuditLogService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
        this.jsonMapper = JsonMapper.builder().build();
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void log(
            UUID companyId,
            UUID actorUserId,
            String actorEmail,
            String actorRole,
            AuditAction action,
            String resourceType,
            String resourceId,
            String ipAddress,
            Map<String, ?> details
    ) {
        try {
            String resolvedIp = (ipAddress != null && !ipAddress.isBlank())
                    ? truncate(ipAddress.trim(), 64)
                    : resolveCurrentRequestIp();

            String detailsJson = serializeDetails(details);

            AuditLog entry = new AuditLog(
                    companyId,
                    actorUserId,
                    truncate(actorEmail, 255),
                    truncate(actorRole, 30),
                    action,
                    truncate(resourceType, 50),
                    truncate(resourceId, 120),
                    resolvedIp,
                    detailsJson
            );
            auditLogRepository.save(entry);
        } catch (Exception ex) {
            log.warn("Failed to persist audit log for action={}: {}", action, ex.getMessage());
        }
    }

    private String serializeDetails(Map<String, ?> details) {
        if (details == null || details.isEmpty()) {
            return null;
        }
        try {
            return jsonMapper.writeValueAsString(details);
        } catch (Exception ex) {
            log.warn("Failed to serialize audit log details: {}", ex.getMessage());
            return null;
        }
    }

    private String resolveCurrentRequestIp() {
        try {
            if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
                HttpServletRequest request = attrs.getRequest();
                String forwarded = request.getHeader("X-Forwarded-For");
                if (forwarded != null && !forwarded.isBlank()) {
                    String first = forwarded.split(",")[0].trim();
                    if (!first.isEmpty()) {
                        return truncate(first, 64);
                    }
                }
                return truncate(request.getRemoteAddr(), 64);
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private String truncate(String value, int maxLength) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() > maxLength ? trimmed.substring(0, maxLength) : trimmed;
    }
}
