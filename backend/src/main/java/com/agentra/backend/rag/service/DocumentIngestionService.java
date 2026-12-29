package com.agentra.backend.rag.service;

import com.agentra.backend.aiconfig.service.AiProviderConfigService;
import com.agentra.backend.document.entity.Document;
import com.agentra.backend.document.entity.DocumentSourceType;
import com.agentra.backend.document.entity.DocumentStatus;
import com.agentra.backend.document.repository.DocumentRepository;
import com.agentra.backend.document.service.SupabaseStorageService;
import com.agentra.backend.embedding.client.GeminiEmbeddingClient;
import com.agentra.backend.rag.dto.ExtractedPage;
import com.agentra.backend.rag.dto.TextChunk;
import com.agentra.backend.rag.repository.DocumentChunkRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

@Service
public class DocumentIngestionService {

    private static final Logger log = LoggerFactory.getLogger(DocumentIngestionService.class);

    private final DocumentRepository documentRepository;
    private final DocumentChunkRepository chunkRepository;
    private final SupabaseStorageService storageService;
    private final DocumentTextExtractorService textExtractorService;
    private final TextChunkingService chunkingService;
    private final AiProviderConfigService aiConfigService;
    private final GeminiEmbeddingClient embeddingClient;
    private final TransactionTemplate transactionTemplate;

    public DocumentIngestionService(
            DocumentRepository documentRepository,
            DocumentChunkRepository chunkRepository,
            SupabaseStorageService storageService,
            DocumentTextExtractorService textExtractorService,
            TextChunkingService chunkingService,
            AiProviderConfigService aiConfigService,
            GeminiEmbeddingClient embeddingClient,
            TransactionTemplate transactionTemplate
    ) {
        this.documentRepository = documentRepository;
        this.chunkRepository = chunkRepository;
        this.storageService = storageService;
        this.textExtractorService = textExtractorService;
        this.chunkingService = chunkingService;
        this.aiConfigService = aiConfigService;
        this.embeddingClient = embeddingClient;
        this.transactionTemplate = transactionTemplate;
    }

    @Async("ragIngestionExecutor")
    public void ingestDocumentAsync(UUID companyId, UUID documentId) {
        String workerId = buildWorkerId();
        Document document = claimForProcessing(companyId, documentId, workerId);
        if (document == null) {
            log.info("Skipping duplicate or ineligible RAG ingestion for companyId={}, documentId={}",
                    companyId, documentId);
            return;
        }

        log.info("Starting async RAG ingestion for companyId={}, documentId={}, workerId={}",
                companyId, documentId, workerId);

        try {
            // 1 & 2. Extract text either by scraping URL or downloading file from Supabase Storage
            List<ExtractedPage> pages;
            if (document.getSourceType() == DocumentSourceType.URL) {
                pages = textExtractorService.extractFromUrl(document.getSourceUrl());
            } else {
                byte[] fileBytes = storageService.downloadFile(document.getStoragePath());
                pages = textExtractorService.extract(fileBytes, document.getFileType());
            }

            // 3. Split into overlapping sentence-aware chunks
            List<TextChunk> chunks = chunkingService.chunkPages(documentId, pages);
            if (chunks.isEmpty()) {
                throw new IllegalArgumentException("Document produced zero non-empty text chunks.");
            }

            // 4. Decrypt tenant's Gemini API key and generate embeddings in batches
            String decryptedApiKey = aiConfigService.getDecryptedGeminiApiKey(companyId);
            List<String> chunkTexts = chunks.stream().map(TextChunk::content).toList();
            List<float[]> embeddings = embeddingClient.embedDocuments(decryptedApiKey, chunkTexts);

            // 5. Atomically replace chunks and mark COMPLETED only if this worker still owns the lease
            boolean completed = Boolean.TRUE.equals(transactionTemplate.execute(status -> {
                Document current = documentRepository.findByIdAndCompanyId(documentId, companyId)
                        .orElseThrow(() -> new IllegalStateException("Document was deleted during ingestion."));

                if (current.getStatus() != DocumentStatus.PROCESSING
                        || (current.getLockedBy() != null && !workerId.equals(current.getLockedBy()))) {
                    log.warn("Aborting stale worker completion for documentId={}, expected workerId={}, actual lockedBy={}",
                            documentId, workerId, current.getLockedBy());
                    return false;
                }

                chunkRepository.deleteByCompanyIdAndDocumentId(companyId, documentId);
                chunkRepository.batchInsert(companyId, documentId, document.getFileName(), chunks, embeddings);

                current.setStatus(DocumentStatus.COMPLETED);
                current.setProcessingStartedAt(null);
                current.setLockedBy(null);
                current.setErrorMessage(null);
                documentRepository.save(current);
                return true;
            }));

            if (completed) {
                log.info("Completed RAG ingestion for documentId={} ({} pages, {} chunks)",
                        documentId, pages.size(), chunks.size());
            }

        } catch (Exception ex) {
            String errorMsg = buildSafeErrorMessage(ex);
            log.error("RAG ingestion failed for companyId={}, documentId={}: {}", companyId, documentId, errorMsg);
            markAsFailed(companyId, documentId, workerId, errorMsg);
        }
    }

    private Document claimForProcessing(UUID companyId, UUID documentId, String workerId) {
        return transactionTemplate.execute(status -> {
            OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
            int claimed = documentRepository.claimForProcessing(documentId, companyId, workerId, now);
            if (claimed == 0) {
                return null;
            }
            return documentRepository.findByIdAndCompanyId(documentId, companyId).orElse(null);
        });
    }

    private void markAsFailed(UUID companyId, UUID documentId, String workerId, String errorMessage) {
        transactionTemplate.executeWithoutResult(status ->
                documentRepository.findByIdAndCompanyId(documentId, companyId).ifPresent(doc -> {
                    if (doc.getStatus() != DocumentStatus.PROCESSING
                            || (doc.getLockedBy() != null && !workerId.equals(doc.getLockedBy()))) {
                        return;
                    }
                    doc.setStatus(DocumentStatus.FAILED);
                    doc.setProcessingStartedAt(null);
                    doc.setLockedBy(null);
                    doc.setErrorMessage(errorMessage);
                    documentRepository.save(doc);
                })
        );
    }

    private String buildWorkerId() {
        String id = Thread.currentThread().getName() + "-" + UUID.randomUUID();
        return id.length() > 120 ? id.substring(0, 120) : id;
    }

    private String buildSafeErrorMessage(Exception ex) {
        String msg = ex.getMessage();
        if (msg == null || msg.isBlank()) {
            msg = ex.getClass().getSimpleName();
        }
        return msg.length() > 1000 ? msg.substring(0, 1000) : msg;
    }
}
