package com.agentra.backend.audit.repository;

import com.agentra.backend.audit.entity.AuditAction;
import com.agentra.backend.audit.entity.AuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface AuditLogRepository extends JpaRepository<AuditLog, UUID> {

    Page<AuditLog> findAllByCompanyIdOrderByCreatedAtDesc(UUID companyId, Pageable pageable);

    Page<AuditLog> findAllByCompanyIdAndActionOrderByCreatedAtDesc(
            UUID companyId,
            AuditAction action,
            Pageable pageable
    );
}
