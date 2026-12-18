package com.agentra.backend.document.dto;

import com.agentra.backend.document.entity.Document;
import com.agentra.backend.document.entity.DocumentAccessLevel;
import com.agentra.backend.document.entity.DocumentSourceType;
import com.agentra.backend.document.entity.DocumentStatus;

import java.time.OffsetDateTime;
import java.util.UUID;

public record DocumentResponse(
        UUID id,
        UUID companyId,
        UUID uploadedBy,
        String fileName,
        String contentType,
        String fileType,
        long fileSize,
        String storagePath,
        DocumentStatus status,
        DocumentAccessLevel accessLevel,
        int minClearanceLevel,
        String department,
        UUID ownerUserId,
        DocumentSourceType sourceType,
        String sourceUrl,
        String errorMessage,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static DocumentResponse from(Document doc) {
        return new DocumentResponse(
                doc.getId(),
                doc.getCompanyId(),
                doc.getUploadedBy(),
                doc.getFileName(),
                doc.getContentType(),
                doc.getFileType(),
                doc.getFileSize(),
                doc.getStoragePath(),
                doc.getStatus(),
                doc.getAccessLevel(),
                doc.getMinClearanceLevel(),
                doc.getDepartment(),
                doc.getOwnerUserId(),
                doc.getSourceType(),
                doc.getSourceUrl(),
                doc.getErrorMessage(),
                doc.getCreatedAt(),
                doc.getUpdatedAt()
        );
    }
}