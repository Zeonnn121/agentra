-- Migration: Enterprise Audit Logging (audit_logs) & Chat Telemetry/Feedback
-- Target: Supabase PostgreSQL

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_email VARCHAR(255),
    actor_role VARCHAR(30),
    action VARCHAR(60) NOT NULL,
    resource_type VARCHAR(50),
    resource_id VARCHAR(120),
    ip_address VARCHAR(64),
    details_json TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_company_created
    ON audit_logs (company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_company_action_created
    ON audit_logs (company_id, action, created_at DESC);

ALTER TABLE chat_messages
    ADD COLUMN IF NOT EXISTS prompt_tokens INT,
    ADD COLUMN IF NOT EXISTS completion_tokens INT,
    ADD COLUMN IF NOT EXISTS total_tokens INT,
    ADD COLUMN IF NOT EXISTS latency_ms INT,
    ADD COLUMN IF NOT EXISTS feedback VARCHAR(10),
    ADD COLUMN IF NOT EXISTS feedback_comment VARCHAR(500);

CREATE INDEX IF NOT EXISTS idx_chat_messages_company_role_created
    ON chat_messages (company_id, role, created_at DESC);
