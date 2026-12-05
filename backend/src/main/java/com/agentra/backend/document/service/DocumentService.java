package com.agentra.backend.document.service;

import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.document.dto.DocumentResponse;
import com.agentra.backend.document.entity.Document;
import com.agentra.backend.document.entity.DocumentStatus;
import com.agentra.backend.document.repository.DocumentRepository;
import com.agentra.backend.rag.service.DocumentIngestionService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class DocumentService {

    private static final long MAX_FILE_SIZE_BYTES = 10L * 1024 * 1024; // 10 MB

    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "application/pdf",
            "text/plain",
            "text/markdown"
    );

    private final DocumentRepository documentRepository;
    private final SupabaseStorageService storageService;
    private final DocumentIngestionService ingestionService;

    public DocumentService(
            DocumentRepository documentRepository,
            SupabaseStorageService storageService,
            DocumentIngestionService ingestionService
    ) {
        this.documentRepository = documentRepository;
        this.storageService = storageService;
        this.ingestionService = ingestionService;
    }

    @Transactional
    public DocumentResponse uploadDocument(UUID companyId, UUID uploadedBy, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("File must not be empty.");
        }

        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new IllegalArgumentException("File exceeds maximum allowed size of 10 MB.");
        }

        String originalName = file.getOriginalFilename();
        if (originalName == null || originalName.isBlank()) {
            throw new IllegalArgumentException("File name is required.");
        }

        String contentType = resolveContentType(originalName, file.getContentType());
        if (!ALLOWED_CONTENT_TYPES.contains(contentType)) {
            throw new IllegalArgumentException(
                    "Unsupported file type '" + contentType + "'. Allowed types: PDF, TXT, MD."
            );
        }

        String fileType = resolveFileType(contentType);
        UUID documentId = UUID.randomUUID();
        String safeFileName = sanitizeFileName(originalName);
        String storagePath = companyId + "/" + documentId + "_" + safeFileName;

        byte[] fileBytes;
        try {
            fileBytes = file.getBytes();
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to read uploaded file.", ex);
        }

        storageService.uploadFile(storagePath, fileBytes, contentType);

        Document document = new Document(
                documentId,
                companyId,
                uploadedBy,
                originalName.trim(),
                contentType,
                fileType,
                file.getSize(),
                storagePath,
                DocumentStatus.UPLOADED
        );

        try {
            Document saved = documentRepository.save(document);
            triggerIngestionAfterCommit(companyId, saved.getId());
            return DocumentResponse.from(saved);
        } catch (RuntimeException ex) {
            try {
                storageService.deleteFile(storagePath);
            } catch (RuntimeException ignored) {
            }
            throw ex;
        }
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> listCompanyDocuments(UUID companyId) {
        return documentRepository.findAllByCompanyIdOrderByCreatedAtDesc(companyId)
                .stream()
                .map(DocumentResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public DocumentResponse getDocument(UUID companyId, UUID documentId) {
        Document document = documentRepository.findByIdAndCompanyId(documentId, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found with id: " + documentId));
        return DocumentResponse.from(document);
    }

    @Transactional
    public DocumentResponse reprocessDocument(UUID companyId, UUID documentId) {
        Document document = documentRepository.findByIdAndCompanyId(documentId, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found with id: " + documentId));

        if (document.getStatus() == DocumentStatus.PROCESSING) {
            throw new IllegalArgumentException("Document is already being processed.");
        }

        document.setStatus(DocumentStatus.UPLOADED);
        document.setErrorMessage(null);
        Document saved = documentRepository.save(document);

        triggerIngestionAfterCommit(companyId, saved.getId());
        return DocumentResponse.from(saved);
    }

    @Transactional
    public void deleteDocument(UUID companyId, UUID documentId) {
        Document document = documentRepository.findByIdAndCompanyId(documentId, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found with id: " + documentId));

        storageService.deleteFile(document.getStoragePath());
        // ON DELETE CASCADE on document_chunks automatically removes all chunks for this document
        documentRepository.delete(document);
    }

    private void triggerIngestionAfterCommit(UUID companyId, UUID documentId) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    ingestionService.ingestDocumentAsync(companyId, documentId);
                }
            });
        } else {
            ingestionService.ingestDocumentAsync(companyId, documentId);
        }
    }

    private String resolveContentType(String fileName, String providedContentType) {
        String lower = fileName.toLowerCase();
        if (lower.endsWith(".md")) {
            return "text/markdown";
        }
        if (lower.endsWith(".txt")) {
            return "text/plain";
        }
        if (lower.endsWith(".pdf")) {
            return "application/pdf";
        }
        return providedContentType != null ? providedContentType.toLowerCase() : "application/octet-stream";
    }

    private String resolveFileType(String contentType) {
        return switch (contentType) {
            case "application/pdf" -> "PDF";
            case "text/markdown" -> "MD";
            default -> "TXT";
        };
    }

    private String sanitizeFileName(String fileName) {
        String cleaned = fileName.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
        return cleaned.length() > 120 ? cleaned.substring(cleaned.length() - 120) : cleaned;
    }
}