package com.agentra.backend.document.dto;

import com.agentra.backend.document.entity.Document;
import com.agentra.backend.document.entity.DocumentStatus;

import java.time.OffsetDateTime;
import java.util.UUID;

public record DocumentResponse(
        UUID id,
        UUID companyId,
        UUID uploadedBy,
        String fileName,
        String contentType,
        long fileSize,
        String storagePath,
        DocumentStatus status,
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
                doc.getFileSize(),
                doc.getStoragePath(),
                doc.getStatus(),
                doc.getCreatedAt(),
                doc.getUpdatedAt()
        );
    }
}