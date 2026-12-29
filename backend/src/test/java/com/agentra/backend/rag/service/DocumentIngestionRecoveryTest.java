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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.data.domain.Pageable;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class DocumentIngestionRecoveryTest {

    private DocumentRepository documentRepository;
    private DocumentChunkRepository chunkRepository;
    private SupabaseStorageService storageService;
    private DocumentTextExtractorService textExtractorService;
    private TextChunkingService chunkingService;
    private AiProviderConfigService aiConfigService;
    private GeminiEmbeddingClient embeddingClient;
    private DocumentIngestionService mockedIngestionService;
    private TransactionTemplate transactionTemplate;

    @BeforeEach
    void setUp() {
        documentRepository = mock(DocumentRepository.class);
        chunkRepository = mock(DocumentChunkRepository.class);
        storageService = mock(SupabaseStorageService.class);
        textExtractorService = mock(DocumentTextExtractorService.class);
        chunkingService = mock(TextChunkingService.class);
        aiConfigService = mock(AiProviderConfigService.class);
        embeddingClient = mock(GeminiEmbeddingClient.class);
        mockedIngestionService = mock(DocumentIngestionService.class);

        transactionTemplate = new TransactionTemplate() {
            @Override
            public <T> T execute(TransactionCallback<T> action) {
                return action.doInTransaction(new SimpleTransactionStatus());
            }
        };
    }

    @Test
    void recoverStaleDocuments_failsExhaustedAndRequeuesEligibleWithTenantIsolation() {
        UUID companyA = UUID.randomUUID();
        UUID companyB = UUID.randomUUID();
        UUID docA = UUID.randomUUID();
        UUID docB = UUID.randomUUID();

        Document staleA = buildDoc(docA, companyA, DocumentStatus.PROCESSING, 0);
        Document staleB = buildDoc(docB, companyB, DocumentStatus.UPLOADED, 1);

        when(documentRepository.failExhaustedStaleDocuments(any(), any(), eq(3), anyString(), any()))
                .thenReturn(2);
        when(documentRepository.findStaleRecoverableDocuments(any(), any(), eq(3), any(Pageable.class)))
                .thenReturn(List.of(staleA, staleB));
        when(documentRepository.claimForRecovery(eq(docA), eq(companyA), any(), any(), eq(3), any()))
                .thenReturn(1);
        when(documentRepository.claimForRecovery(eq(docB), eq(companyB), any(), any(), eq(3), any()))
                .thenReturn(1);

        DocumentIngestionRecoveryService recoveryService = new DocumentIngestionRecoveryService(
                documentRepository,
                mockedIngestionService,
                transactionTemplate,
                true,
                2,
                10,
                3,
                20
        );

        int requeued = recoveryService.recoverStaleDocuments();

        assertEquals(2, requeued);
        verify(documentRepository).failExhaustedStaleDocuments(any(), any(), eq(3), anyString(), any());
        verify(mockedIngestionService).ingestDocumentAsync(companyA, docA);
        verify(mockedIngestionService).ingestDocumentAsync(companyB, docB);
        verify(mockedIngestionService, never()).ingestDocumentAsync(companyA, docB);
        verify(mockedIngestionService, never()).ingestDocumentAsync(companyB, docA);
    }

    @Test
    void recoverStaleDocuments_skipsDocumentAlreadyClaimedByAnotherWorker() {
        UUID companyId = UUID.randomUUID();
        UUID docId = UUID.randomUUID();
        Document stale = buildDoc(docId, companyId, DocumentStatus.PROCESSING, 0);

        when(documentRepository.failExhaustedStaleDocuments(any(), any(), eq(3), anyString(), any()))
                .thenReturn(0);
        when(documentRepository.findStaleRecoverableDocuments(any(), any(), eq(3), any(Pageable.class)))
                .thenReturn(List.of(stale));
        when(documentRepository.claimForRecovery(eq(docId), eq(companyId), any(), any(), eq(3), any()))
                .thenReturn(0);

        DocumentIngestionRecoveryService recoveryService = new DocumentIngestionRecoveryService(
                documentRepository,
                mockedIngestionService,
                transactionTemplate,
                true,
                2,
                10,
                3,
                20
        );

        int requeued = recoveryService.recoverStaleDocuments();

        assertEquals(0, requeued);
        verifyNoInteractions(mockedIngestionService);
    }

    @Test
    void recoverStaleDocuments_handlesRejectedExecutorTaskWithoutCrashing() {
        UUID companyId = UUID.randomUUID();
        UUID doc1 = UUID.randomUUID();
        UUID doc2 = UUID.randomUUID();

        when(documentRepository.failExhaustedStaleDocuments(any(), any(), eq(3), anyString(), any()))
                .thenReturn(0);
        when(documentRepository.findStaleRecoverableDocuments(any(), any(), eq(3), any(Pageable.class)))
                .thenReturn(List.of(
                        buildDoc(doc1, companyId, DocumentStatus.UPLOADED, 0),
                        buildDoc(doc2, companyId, DocumentStatus.UPLOADED, 0)
                ));
        when(documentRepository.claimForRecovery(eq(doc1), eq(companyId), any(), any(), eq(3), any()))
                .thenReturn(1);
        when(documentRepository.claimForRecovery(eq(doc2), eq(companyId), any(), any(), eq(3), any()))
                .thenReturn(1);
        doThrow(new TaskRejectedException("Queue full"))
                .when(mockedIngestionService).ingestDocumentAsync(companyId, doc1);

        DocumentIngestionRecoveryService recoveryService = new DocumentIngestionRecoveryService(
                documentRepository,
                mockedIngestionService,
                transactionTemplate,
                true,
                2,
                10,
                3,
                20
        );

        int requeued = recoveryService.recoverStaleDocuments();

        assertEquals(1, requeued);
        verify(mockedIngestionService).ingestDocumentAsync(companyId, doc2);
    }

    @Test
    void ingestDocumentAsync_skipsWorkWhenAtomicClaimFails() {
        UUID companyId = UUID.randomUUID();
        UUID docId = UUID.randomUUID();

        when(documentRepository.claimForProcessing(eq(docId), eq(companyId), anyString(), any(OffsetDateTime.class)))
                .thenReturn(0);

        DocumentIngestionService service = new DocumentIngestionService(
                documentRepository,
                chunkRepository,
                storageService,
                textExtractorService,
                chunkingService,
                aiConfigService,
                embeddingClient,
                transactionTemplate
        );

        service.ingestDocumentAsync(companyId, docId);

        verifyNoInteractions(storageService, textExtractorService, chunkingService, aiConfigService, embeddingClient, chunkRepository);
    }

    @Test
    void ingestDocumentAsync_abortsCompletionWhenLeaseOwnerChanged() {
        UUID companyId = UUID.randomUUID();
        UUID docId = UUID.randomUUID();
        Document claimed = buildDoc(docId, companyId, DocumentStatus.PROCESSING, 0);
        claimed.setLockedBy("other-instance-worker");

        when(documentRepository.claimForProcessing(eq(docId), eq(companyId), anyString(), any(OffsetDateTime.class)))
                .thenReturn(1);
        when(documentRepository.findByIdAndCompanyId(docId, companyId))
                .thenReturn(Optional.of(claimed));
        when(storageService.downloadFile(claimed.getStoragePath()))
                .thenReturn(new byte[]{1, 2, 3});
        when(textExtractorService.extract(any(), eq("PDF")))
                .thenReturn(List.of(new ExtractedPage(1, "hello world")));
        when(chunkingService.chunkPages(eq(docId), any()))
                .thenReturn(List.of(new TextChunk(docId, 0, 1, "hello world", 11)));
        when(aiConfigService.getDecryptedGeminiApiKey(companyId))
                .thenReturn("fake-key");
        when(embeddingClient.embedDocuments(eq("fake-key"), any()))
                .thenReturn(List.of(new float[]{1.0f}));

        DocumentIngestionService service = new DocumentIngestionService(
                documentRepository,
                chunkRepository,
                storageService,
                textExtractorService,
                chunkingService,
                aiConfigService,
                embeddingClient,
                transactionTemplate
        );

        service.ingestDocumentAsync(companyId, docId);

        verify(chunkRepository, never()).deleteByCompanyIdAndDocumentId(any(), any());
        verify(chunkRepository, never()).batchInsert(any(), any(), anyString(), any(), any());
        assertEquals(DocumentStatus.PROCESSING, claimed.getStatus());
    }

    @Test
    void ingestDocumentAsync_clearsLeaseAndMarksCompletedOnSuccess() {
        UUID companyId = UUID.randomUUID();
        UUID docId = UUID.randomUUID();
        Document claimed = buildDoc(docId, companyId, DocumentStatus.PROCESSING, 1);

        when(documentRepository.claimForProcessing(eq(docId), eq(companyId), anyString(), any(OffsetDateTime.class)))
                .thenAnswer(inv -> {
                    claimed.setLockedBy(inv.getArgument(2));
                    return 1;
                });
        when(documentRepository.findByIdAndCompanyId(docId, companyId))
                .thenReturn(Optional.of(claimed));
        when(storageService.downloadFile(claimed.getStoragePath()))
                .thenReturn(new byte[]{1, 2, 3});
        when(textExtractorService.extract(any(), eq("PDF")))
                .thenReturn(List.of(new ExtractedPage(1, "hello world")));
        when(chunkingService.chunkPages(eq(docId), any()))
                .thenReturn(List.of(new TextChunk(docId, 0, 1, "hello world", 11)));
        when(aiConfigService.getDecryptedGeminiApiKey(companyId))
                .thenReturn("fake-key");
        when(embeddingClient.embedDocuments(eq("fake-key"), any()))
                .thenReturn(List.of(new float[]{1.0f}));

        DocumentIngestionService service = new DocumentIngestionService(
                documentRepository,
                chunkRepository,
                storageService,
                textExtractorService,
                chunkingService,
                aiConfigService,
                embeddingClient,
                transactionTemplate
        );

        service.ingestDocumentAsync(companyId, docId);

        verify(chunkRepository).deleteByCompanyIdAndDocumentId(companyId, docId);
        verify(chunkRepository).batchInsert(eq(companyId), eq(docId), eq(claimed.getFileName()), any(), any());
        assertEquals(DocumentStatus.COMPLETED, claimed.getStatus());
        assertNull(claimed.getLockedBy());
        assertNull(claimed.getProcessingStartedAt());
    }

    private Document buildDoc(UUID docId, UUID companyId, DocumentStatus status, int retryCount) {
        Document doc = new Document(
                docId,
                companyId,
                UUID.randomUUID(),
                "policy.pdf",
                "application/pdf",
                "PDF",
                1234L,
                companyId + "/" + docId + "_policy.pdf",
                status
        );
        doc.setSourceType(DocumentSourceType.FILE);
        doc.setRetryCount(retryCount);
        return doc;
    }
}
