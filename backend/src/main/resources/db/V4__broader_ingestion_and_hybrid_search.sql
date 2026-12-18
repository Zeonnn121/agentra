-- Migration: Broader Knowledge Ingestion (DOCX, CSV, Web URLs) & Hybrid Search (tsvector + GIN)
-- Target: Supabase PostgreSQL

ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS source_type VARCHAR(20) NOT NULL DEFAULT 'FILE',
    ADD COLUMN IF NOT EXISTS source_url TEXT;

ALTER TABLE documents
    DROP CONSTRAINT IF EXISTS documents_source_type_check;

ALTER TABLE documents
    ADD CONSTRAINT documents_source_type_check
    CHECK (source_type IN ('FILE', 'URL'));

ALTER TABLE document_chunks
    ADD COLUMN IF NOT EXISTS search_vector tsvector
    GENERATED ALWAYS AS (to_tsvector('english', coalesce(content, ''))) STORED;

CREATE INDEX IF NOT EXISTS idx_document_chunks_search_vector
    ON document_chunks USING GIN (search_vector);
