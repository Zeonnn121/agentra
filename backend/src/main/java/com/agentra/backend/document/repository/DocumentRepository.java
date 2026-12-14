package com.agentra.backend.document.repository;

import com.agentra.backend.document.entity.Document;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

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
}