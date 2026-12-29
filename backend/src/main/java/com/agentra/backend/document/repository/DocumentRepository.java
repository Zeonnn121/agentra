package com.agentra.backend.document.repository;

import com.agentra.backend.document.entity.Document;
import com.agentra.backend.document.entity.DocumentStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface DocumentRepository extends JpaRepository<Document, UUID> {

    List<Document> findAllByCompanyIdOrderByCreatedAtDesc(UUID companyId);

    Optional<Document> findByIdAndCompanyId(UUID id, UUID companyId);

    @Query("""
            SELECT d FROM Document d
            WHERE d.companyId = :companyId
              AND d.minClearanceLevel <= :clearanceLevel
              AND (d.department IS NULL OR :isAdmin = true OR LOWER(d.department) = LOWER(:department))
              AND (d.ownerUserId IS NULL OR :isAdmin = true OR d.ownerUserId = :userId)
            ORDER BY d.createdAt DESC
            """)
    List<Document> findAccessibleDocuments(
            @Param("companyId") UUID companyId,
            @Param("clearanceLevel") int clearanceLevel,
            @Param("isAdmin") boolean isAdmin,
            @Param("department") String department,
            @Param("userId") UUID userId
    );

    @Query("""
            SELECT d FROM Document d
            WHERE d.id = :id
              AND d.companyId = :companyId
              AND d.minClearanceLevel <= :clearanceLevel
              AND (d.department IS NULL OR :isAdmin = true OR LOWER(d.department) = LOWER(:department))
              AND (d.ownerUserId IS NULL OR :isAdmin = true OR d.ownerUserId = :userId)
            """)
    Optional<Document> findAccessibleById(
            @Param("id") UUID id,
            @Param("companyId") UUID companyId,
            @Param("clearanceLevel") int clearanceLevel,
            @Param("isAdmin") boolean isAdmin,
            @Param("department") String department,
            @Param("userId") UUID userId
    );

    @Query("""
            SELECT d FROM Document d
            WHERE d.companyId = :companyId
              AND d.status = com.agentra.backend.document.entity.DocumentStatus.COMPLETED
              AND d.minClearanceLevel <= :clearanceLevel
              AND (d.department IS NULL OR :isAdmin = true OR LOWER(d.department) = LOWER(:department))
              AND (d.ownerUserId IS NULL OR :isAdmin = true OR d.ownerUserId = :userId)
            ORDER BY d.createdAt DESC
            """)
    List<Document> findAccessibleCompletedDocuments(
            @Param("companyId") UUID companyId,
            @Param("clearanceLevel") int clearanceLevel,
            @Param("isAdmin") boolean isAdmin,
            @Param("department") String department,
            @Param("userId") UUID userId
    );

    /**
     * Atomically transitions a document from UPLOADED -> PROCESSING scoped by company_id.
     * Returns 1 if this worker won the claim, 0 if another worker already claimed/changed/deleted it.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE Document d
            SET d.status = com.agentra.backend.document.entity.DocumentStatus.PROCESSING,
                d.processingStartedAt = :now,
                d.lockedBy = :workerId,
                d.errorMessage = NULL,
                d.updatedAt = :now
            WHERE d.id = :id
              AND d.companyId = :companyId
              AND d.status = com.agentra.backend.document.entity.DocumentStatus.UPLOADED
            """)
    int claimForProcessing(
            @Param("id") UUID id,
            @Param("companyId") UUID companyId,
            @Param("workerId") String workerId,
            @Param("now") OffsetDateTime now
    );

    /**
     * Marks stale UPLOADED or PROCESSING documents that have exhausted automatic retries as FAILED.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE Document d
            SET d.status = com.agentra.backend.document.entity.DocumentStatus.FAILED,
                d.processingStartedAt = NULL,
                d.lockedBy = NULL,
                d.errorMessage = :errorMessage,
                d.updatedAt = :now
            WHERE d.retryCount >= :maxRetries
              AND (
                  (d.status = com.agentra.backend.document.entity.DocumentStatus.UPLOADED AND d.updatedAt < :uploadedCutoff)
                  OR (d.status = com.agentra.backend.document.entity.DocumentStatus.PROCESSING
                      AND COALESCE(d.processingStartedAt, d.updatedAt) < :processingCutoff)
              )
            """)
    int failExhaustedStaleDocuments(
            @Param("uploadedCutoff") OffsetDateTime uploadedCutoff,
            @Param("processingCutoff") OffsetDateTime processingCutoff,
            @Param("maxRetries") int maxRetries,
            @Param("errorMessage") String errorMessage,
            @Param("now") OffsetDateTime now
    );

    /**
     * Finds stale documents eligible for automatic recovery, oldest first.
     */
    @Query("""
            SELECT d FROM Document d
            WHERE d.retryCount < :maxRetries
              AND (
                  (d.status = com.agentra.backend.document.entity.DocumentStatus.UPLOADED AND d.updatedAt < :uploadedCutoff)
                  OR (d.status = com.agentra.backend.document.entity.DocumentStatus.PROCESSING
                      AND COALESCE(d.processingStartedAt, d.updatedAt) < :processingCutoff)
              )
            ORDER BY COALESCE(d.processingStartedAt, d.updatedAt) ASC
            """)
    List<Document> findStaleRecoverableDocuments(
            @Param("uploadedCutoff") OffsetDateTime uploadedCutoff,
            @Param("processingCutoff") OffsetDateTime processingCutoff,
            @Param("maxRetries") int maxRetries,
            Pageable pageable
    );

    /**
     * Atomically requeues a stale document for recovery (incrementing retryCount) strictly scoped by companyId.
     * Returns 1 if this recovery sweep claimed it, 0 if another instance or manual action changed it first.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE Document d
            SET d.status = com.agentra.backend.document.entity.DocumentStatus.UPLOADED,
                d.processingStartedAt = NULL,
                d.lockedBy = NULL,
                d.lastRecoveredAt = :now,
                d.retryCount = d.retryCount + 1,
                d.errorMessage = NULL,
                d.updatedAt = :now
            WHERE d.id = :id
              AND d.companyId = :companyId
              AND d.retryCount < :maxRetries
              AND (
                  (d.status = com.agentra.backend.document.entity.DocumentStatus.UPLOADED AND d.updatedAt < :uploadedCutoff)
                  OR (d.status = com.agentra.backend.document.entity.DocumentStatus.PROCESSING
                      AND COALESCE(d.processingStartedAt, d.updatedAt) < :processingCutoff)
              )
            """)
    int claimForRecovery(
            @Param("id") UUID id,
            @Param("companyId") UUID companyId,
            @Param("uploadedCutoff") OffsetDateTime uploadedCutoff,
            @Param("processingCutoff") OffsetDateTime processingCutoff,
            @Param("maxRetries") int maxRetries,
            @Param("now") OffsetDateTime now
    );

    /**
     * Counts documents currently in a given status for a company (useful for tests/observability).
     */
    long countByCompanyIdAndStatus(UUID companyId, DocumentStatus status);
}
