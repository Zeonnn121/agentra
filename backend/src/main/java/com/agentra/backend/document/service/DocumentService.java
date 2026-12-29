package com.agentra.backend.document.service;

import com.agentra.backend.common.exception.ResourceNotFoundException;
import com.agentra.backend.document.dto.DocumentResponse;
import com.agentra.backend.document.dto.IngestUrlRequest;
import com.agentra.backend.document.dto.UpdateDocumentAccessRequest;
import com.agentra.backend.document.entity.Document;
import com.agentra.backend.document.entity.DocumentAccessLevel;
import com.agentra.backend.document.entity.DocumentSourceType;
import com.agentra.backend.document.entity.DocumentStatus;
import com.agentra.backend.document.repository.DocumentRepository;
import com.agentra.backend.mcp.service.McpUrlValidator;
import com.agentra.backend.rag.service.DocumentIngestionService;
import com.agentra.backend.user.entity.User;
import com.agentra.backend.user.entity.UserRole;
import com.agentra.backend.user.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class DocumentService {

    private static final long MAX_FILE_SIZE_BYTES = 10L * 1024 * 1024; // 10 MB
    private static final String DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "application/pdf",
            DOCX_MIME,
            "text/plain",
            "text/markdown",
            "text/csv"
    );

    private final DocumentRepository documentRepository;
    private final SupabaseStorageService storageService;
    private final DocumentIngestionService ingestionService;
    private final UserRepository userRepository;
    private final McpUrlValidator urlValidator;

    public DocumentService(
            DocumentRepository documentRepository,
            SupabaseStorageService storageService,
            DocumentIngestionService ingestionService,
            UserRepository userRepository,
            McpUrlValidator urlValidator
    ) {
        this.documentRepository = documentRepository;
        this.storageService = storageService;
        this.ingestionService = ingestionService;
        this.userRepository = userRepository;
        this.urlValidator = urlValidator;
    }

    @Transactional
    public DocumentResponse uploadDocument(
            UUID companyId,
            UUID uploadedBy,
            MultipartFile file,
            DocumentAccessLevel accessLevel,
            String department,
            UUID ownerUserId
    ) {
        ResolvedRbac rbac = resolveUploadPermissions(companyId, uploadedBy, accessLevel, department, ownerUserId);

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
                    "Unsupported file type '" + contentType + "'. Allowed types: PDF, DOCX, TXT, MD, CSV."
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
        document.setSourceType(DocumentSourceType.FILE);
        document.setAccessLevel(rbac.accessLevel());
        document.setDepartment(rbac.department());
        document.setOwnerUserId(ownerUserId);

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

    @Transactional
    public DocumentResponse ingestUrl(UUID companyId, UUID uploadedBy, IngestUrlRequest request) {
        ResolvedRbac rbac = resolveUploadPermissions(
                companyId,
                uploadedBy,
                request.accessLevel(),
                request.department(),
                request.ownerUserId()
        );

        String normalizedUrl = urlValidator.validateWebUrl(request.url());
        UUID documentId = UUID.randomUUID();
        String title = deriveUrlTitle(request.title(), normalizedUrl);

        Document document = new Document(
                documentId,
                companyId,
                uploadedBy,
                title,
                "text/html",
                "URL",
                0L,
                companyId + "/" + documentId + "_url",
                DocumentStatus.UPLOADED
        );
        document.setSourceType(DocumentSourceType.URL);
        document.setSourceUrl(normalizedUrl);
        document.setAccessLevel(rbac.accessLevel());
        document.setDepartment(rbac.department());
        document.setOwnerUserId(request.ownerUserId());

        Document saved = documentRepository.save(document);
        triggerIngestionAfterCommit(companyId, saved.getId());
        return DocumentResponse.from(saved);
    }

    private ResolvedRbac resolveUploadPermissions(
            UUID companyId,
            UUID uploadedBy,
            DocumentAccessLevel accessLevel,
            String department,
            UUID ownerUserId
    ) {
        User uploader = loadCompanyUser(companyId, uploadedBy);
        DocumentAccessLevel resolvedAccessLevel = accessLevel != null ? accessLevel : DocumentAccessLevel.INTERNAL;
        String resolvedDepartment = normalizeDepartment(department);

        if (uploader.getRole() == UserRole.MANAGER) {
            if (resolvedAccessLevel == DocumentAccessLevel.ADMIN_ONLY) {
                throw new AccessDeniedException("Managers cannot upload ADMIN_ONLY documents.");
            }
            if (resolvedDepartment == null) {
                resolvedDepartment = uploader.getDepartment();
            } else if (uploader.getDepartment() == null
                    || !uploader.getDepartment().equalsIgnoreCase(resolvedDepartment)) {
                throw new AccessDeniedException("Managers can only upload documents for their own department.");
            }
        } else if (uploader.getRole() != UserRole.COMPANY_ADMIN) {
            throw new AccessDeniedException("Only Company Admins or Managers can upload documents.");
        }

        validateOwnerUser(companyId, ownerUserId);
        return new ResolvedRbac(resolvedAccessLevel, resolvedDepartment);
    }

    private record ResolvedRbac(DocumentAccessLevel accessLevel, String department) {
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> listCompanyDocuments(UUID companyId, UUID userId) {
        User caller = loadCompanyUser(companyId, userId);
        return documentRepository.findAccessibleDocuments(
                        companyId,
                        caller.getRole().getClearanceLevel(),
                        caller.getRole() == UserRole.COMPANY_ADMIN,
                        caller.getDepartment(),
                        caller.getId()
                )
                .stream()
                .map(DocumentResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public DocumentResponse getDocument(UUID companyId, UUID userId, UUID documentId) {
        User caller = loadCompanyUser(companyId, userId);
        Document document = documentRepository.findAccessibleById(
                        documentId,
                        companyId,
                        caller.getRole().getClearanceLevel(),
                        caller.getRole() == UserRole.COMPANY_ADMIN,
                        caller.getDepartment(),
                        caller.getId()
                )
                .orElseThrow(() -> new ResourceNotFoundException("Document not found with id: " + documentId));
        return DocumentResponse.from(document);
    }

    @Transactional
    public DocumentResponse updateDocumentAccess(
            UUID companyId,
            UUID documentId,
            UpdateDocumentAccessRequest request
    ) {
        Document document = documentRepository.findByIdAndCompanyId(documentId, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found with id: " + documentId));

        validateOwnerUser(companyId, request.ownerUserId());

        document.setAccessLevel(request.accessLevel());
        document.setDepartment(request.department());
        document.setOwnerUserId(request.ownerUserId());

        return DocumentResponse.from(documentRepository.save(document));
    }

    @Transactional
    public DocumentResponse reprocessDocument(UUID companyId, UUID documentId) {
        Document document = documentRepository.findByIdAndCompanyId(documentId, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found with id: " + documentId));

        if (document.getStatus() == DocumentStatus.PROCESSING) {
            throw new IllegalArgumentException("Document is already being processed.");
        }

        document.setStatus(DocumentStatus.UPLOADED);
        document.setRetryCount(0);
        document.setProcessingStartedAt(null);
        document.setLockedBy(null);
        document.setErrorMessage(null);
        Document saved = documentRepository.save(document);

        triggerIngestionAfterCommit(companyId, saved.getId());
        return DocumentResponse.from(saved);
    }

    @Transactional
    public void deleteDocument(UUID companyId, UUID documentId) {
        Document document = documentRepository.findByIdAndCompanyId(documentId, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found with id: " + documentId));

        if (document.getSourceType() == DocumentSourceType.FILE) {
            storageService.deleteFile(document.getStoragePath());
        }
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
        if (lower.endsWith(".docx")) {
            return DOCX_MIME;
        }
        if (lower.endsWith(".csv")) {
            return "text/csv";
        }
        if (providedContentType != null) {
            String ct = providedContentType.toLowerCase();
            if ("application/csv".equals(ct)) {
                return "text/csv";
            }
            return ct;
        }
        return "application/octet-stream";
    }

    private String resolveFileType(String contentType) {
        return switch (contentType) {
            case "application/pdf" -> "PDF";
            case DOCX_MIME -> "DOCX";
            case "text/markdown" -> "MD";
            case "text/csv" -> "CSV";
            default -> "TXT";
        };
    }

    private String deriveUrlTitle(String providedTitle, String normalizedUrl) {
        if (providedTitle != null && !providedTitle.isBlank()) {
            return providedTitle.trim();
        }
        try {
            URI uri = URI.create(normalizedUrl);
            String host = uri.getHost() != null ? uri.getHost() : normalizedUrl;
            String path = uri.getPath() != null && !uri.getPath().equals("/") ? uri.getPath() : "";
            String combined = host + path;
            return combined.length() > 200 ? combined.substring(0, 200) : combined;
        } catch (Exception ex) {
            return normalizedUrl.length() > 200 ? normalizedUrl.substring(0, 200) : normalizedUrl;
        }
    }

    private User loadCompanyUser(UUID companyId, UUID userId) {
        return userRepository.findById(userId)
                .filter(user -> user.getCompanyId().equals(companyId))
                .orElseThrow(() -> new ResourceNotFoundException("User not found in this company workspace."));
    }

    private void validateOwnerUser(UUID companyId, UUID ownerUserId) {
        if (ownerUserId == null) {
            return;
        }
        boolean existsInCompany = userRepository.findById(ownerUserId)
                .map(user -> user.getCompanyId().equals(companyId))
                .orElse(false);
        if (!existsInCompany) {
            throw new IllegalArgumentException("Owner user not found in this company workspace.");
        }
    }

    private String normalizeDepartment(String department) {
        return (department == null || department.isBlank()) ? null : department.trim();
    }

    private String sanitizeFileName(String fileName) {
        String cleaned = fileName.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
        return cleaned.length() > 120 ? cleaned.substring(cleaned.length() - 120) : cleaned;
    }
}