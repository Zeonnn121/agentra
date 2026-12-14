-- Migration: Hierarchical RBAC (MANAGER tier), Document Pre-Filtering Metadata, and Google OAuth2
-- Target: Supabase PostgreSQL

-- 1. Update users table
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS department VARCHAR(100),
    ADD COLUMN IF NOT EXISTS oauth_provider VARCHAR(30) NOT NULL DEFAULT 'LOCAL',
    ADD COLUMN IF NOT EXISTS oauth_subject VARCHAR(255);

-- Drop any existing role CHECK constraint on users.role and recreate it with MANAGER included
DO $$
DECLARE
    constraint_name text;
BEGIN
    SELECT con.conname INTO constraint_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = ANY(con.conkey)
    WHERE rel.relname = 'users'
      AND con.contype = 'c'
      AND att.attname = 'role'
    LIMIT 1;

    IF constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', constraint_name);
    END IF;
END $$;

ALTER TABLE users
    ADD CONSTRAINT users_role_check
    CHECK (role IN ('COMPANY_ADMIN', 'MANAGER', 'EMPLOYEE'));

-- 2. Update documents table
ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS access_level VARCHAR(20) NOT NULL DEFAULT 'INTERNAL',
    ADD COLUMN IF NOT EXISTS min_clearance_level INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS department VARCHAR(100),
    ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE documents
    DROP CONSTRAINT IF EXISTS documents_access_level_check;

ALTER TABLE documents
    ADD CONSTRAINT documents_access_level_check
    CHECK (access_level IN ('PUBLIC', 'INTERNAL', 'MANAGER', 'ADMIN_ONLY'));

ALTER TABLE documents
    DROP CONSTRAINT IF EXISTS documents_min_clearance_level_check;

ALTER TABLE documents
    ADD CONSTRAINT documents_min_clearance_level_check
    CHECK (min_clearance_level BETWEEN 0 AND 3);

CREATE INDEX IF NOT EXISTS idx_documents_rbac_filter
    ON documents (company_id, min_clearance_level, department, owner_user_id);
