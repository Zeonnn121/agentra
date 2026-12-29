package com.agentra.backend.rag.service;

import com.agentra.backend.document.entity.Document;
import com.agentra.backend.document.repository.DocumentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

@Service
public class DocumentIngestionRecoveryService {

    private static final Logger log = LoggerFactory.getLogger(DocumentIngestionRecoveryService.class);

    private final DocumentRepository documentRepository;
    private final DocumentIngestionService ingestionService;
    private final TransactionTemplate transactionTemplate;
    private final boolean enabled;
    private final long uploadedStaleMinutes;
    private final long processingStaleMinutes;
    private final int maxRetries;
    private final int batchSize;

    public DocumentIngestionRecoveryService(
            DocumentRepository documentRepository,
            DocumentIngestionService ingestionService,
            TransactionTemplate transactionTemplate,
            @Value("${agentra.rag.recovery.enabled:true}") boolean enabled,
            @Value("${agentra.rag.recovery.uploaded-stale-minutes:2}") long uploadedStaleMinutes,
            @Value("${agentra.rag.recovery.processing-stale-minutes:10}") long processingStaleMinutes,
            @Value("${agentra.rag.recovery.max-retries:3}") int maxRetries,
            @Value("${agentra.rag.recovery.batch-size:20}") int batchSize
    ) {
        this.documentRepository = documentRepository;
        this.ingestionService = ingestionService;
        this.transactionTemplate = transactionTemplate;
        this.enabled = enabled;
        this.uploadedStaleMinutes = Math.max(1, uploadedStaleMinutes);
        this.processingStaleMinutes = Math.max(1, processingStaleMinutes);
        this.maxRetries = Math.max(1, maxRetries);
        this.batchSize = Math.max(1, Math.min(batchSize, 100));
    }

    @Scheduled(
            initialDelayString = "${agentra.rag.recovery.initial-delay-ms:15000}",
            fixedDelayString = "${agentra.rag.recovery.interval-ms:60000}"
    )
    public void scheduledSweep() {
        if (!enabled) {
            return;
        }
        try {
            int recovered = recoverStaleDocuments();
            if (recovered > 0) {
                log.info("RAG ingestion recovery sweep requeued {} stale document(s).", recovered);
            }
        } catch (Exception ex) {
            log.warn("RAG ingestion recovery sweep encountered an error: {}", ex.getMessage());
        }
    }

    /**
     * Identifies stale UPLOADED/PROCESSING documents, permanently fails any that exhausted retries,
     * and atomically claims + redispatches eligible ones. Safe across restarts and multiple instances.
     *
     * @return number of documents successfully requeued
     */
    public int recoverStaleDocuments() {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        OffsetDateTime uploadedCutoff = now.minusMinutes(uploadedStaleMinutes);
        OffsetDateTime processingCutoff = now.minusMinutes(processingStaleMinutes);

        String exhaustedMessage = "Ingestion failed after exceeding maximum recovery attempts (" + maxRetries + ").";
        Integer failedCount = transactionTemplate.execute(status ->
                documentRepository.failExhaustedStaleDocuments(
                        uploadedCutoff,
                        processingCutoff,
                        maxRetries,
                        exhaustedMessage,
                        now
                )
        );
        if (failedCount != null && failedCount > 0) {
            log.warn("Marked {} stale RAG document(s) as FAILED after reaching maxRetries={}.",
                    failedCount, maxRetries);
        }

        List<Document> candidates = documentRepository.findStaleRecoverableDocuments(
                uploadedCutoff,
                processingCutoff,
                maxRetries,
                PageRequest.of(0, batchSize)
        );

        int requeued = 0;
        for (Document candidate : candidates) {
            UUID documentId = candidate.getId();
            UUID companyId = candidate.getCompanyId();

            Integer claimed = transactionTemplate.execute(status ->
                    documentRepository.claimForRecovery(
                            documentId,
                            companyId,
                            uploadedCutoff,
                            processingCutoff,
                            maxRetries,
                            now
                    )
            );

            if (claimed == null || claimed == 0) {
                continue;
            }

            try {
                ingestionService.ingestDocumentAsync(companyId, documentId);
                requeued++;
                log.info("Recovered stale document for companyId={}, documentId={} (attempt {}/{})",
                        companyId, documentId, candidate.getRetryCount() + 1, maxRetries);
            } catch (TaskRejectedException ex) {
                log.warn("Ingestion executor queue is full; documentId={} will be retried on next sweep.",
                        documentId);
            }
        }

        return requeued;
    }
}
