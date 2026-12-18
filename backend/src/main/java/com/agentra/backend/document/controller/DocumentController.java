package com.agentra.backend.document.controller;

import com.agentra.backend.document.dto.DocumentResponse;
import com.agentra.backend.document.dto.IngestUrlRequest;
import com.agentra.backend.document.dto.UpdateDocumentAccessRequest;
import com.agentra.backend.document.entity.DocumentAccessLevel;
import com.agentra.backend.document.service.DocumentService;
import com.agentra.backend.security.AuthenticatedUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/documents")
public class DocumentController {

    private final DocumentService documentService;

    public DocumentController(DocumentService documentService) {
        this.documentService = documentService;
    }

    @PostMapping(value = {"", "/upload"}, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<DocumentResponse> uploadDocument(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "accessLevel", required = false) DocumentAccessLevel accessLevel,
            @RequestParam(value = "department", required = false) String department,
            @RequestParam(value = "ownerUserId", required = false) UUID ownerUserId
    ) {
        DocumentResponse response = documentService.uploadDocument(
                currentUser.companyId(),
                currentUser.userId(),
                file,
                accessLevel,
                department,
                ownerUserId
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/url")
    public ResponseEntity<DocumentResponse> ingestUrl(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody IngestUrlRequest request
    ) {
        DocumentResponse response = documentService.ingestUrl(
                currentUser.companyId(),
                currentUser.userId(),
                request
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    public ResponseEntity<List<DocumentResponse>> listDocuments(
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return ResponseEntity.ok(documentService.listCompanyDocuments(
                currentUser.companyId(),
                currentUser.userId()
        ));
    }

    @GetMapping("/{id}")
    public ResponseEntity<DocumentResponse> getDocument(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable UUID id
    ) {
        return ResponseEntity.ok(documentService.getDocument(
                currentUser.companyId(),
                currentUser.userId(),
                id
        ));
    }

    @PatchMapping("/{id}/access")
    public ResponseEntity<DocumentResponse> updateDocumentAccess(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateDocumentAccessRequest request
    ) {
        return ResponseEntity.ok(documentService.updateDocumentAccess(
                currentUser.companyId(),
                id,
                request
        ));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteDocument(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable UUID id
    ) {
        documentService.deleteDocument(currentUser.companyId(), id);
        return ResponseEntity.noContent().build();
    }
    @PostMapping("/{id}/reprocess")
    public ResponseEntity<DocumentResponse> reprocessDocument(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable UUID id
    ) {
        DocumentResponse response = documentService.reprocessDocument(currentUser.companyId(), id);
        return ResponseEntity.accepted().body(response);
    }
}