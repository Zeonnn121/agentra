-- Migration: Multi-Provider BYOK AI Configuration
-- Target: Supabase PostgreSQL

ALTER TABLE ai_provider_configs
    ADD COLUMN IF NOT EXISTS base_url TEXT,
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_ai_provider_configs_company_active
    ON ai_provider_configs (company_id, is_active, updated_at DESC);
