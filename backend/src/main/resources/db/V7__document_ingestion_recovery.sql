-- Migration: Crash Recovery & Safe Lease Tracking for Async RAG Document Ingestion
-- Target: Supabase PostgreSQL

ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS processing_started_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_recovered_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS retry_count INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS locked_by VARCHAR(120);

CREATE INDEX IF NOT EXISTS idx_documents_recovery_uploaded
    ON documents (status, updated_at)
    WHERE status = 'UPLOADED';

CREATE INDEX IF NOT EXISTS idx_documents_recovery_processing
    ON documents (status, processing_started_at, updated_at)
    WHERE status = 'PROCESSING';
