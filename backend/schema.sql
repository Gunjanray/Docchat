CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS repositories (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE,
    commit_sha text NOT NULL,
    document_count integer NOT NULL,
    chunk_count integer NOT NULL
);

ALTER TABLE repositories ADD COLUMN IF NOT EXISTS embedding_model text NOT NULL DEFAULT 'text-embedding-3-small';

CREATE TABLE IF NOT EXISTS chunks (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    repository_id bigint NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    path text NOT NULL,
    heading text NOT NULL,
    line_start integer NOT NULL,
    line_end integer NOT NULL,
    content text NOT NULL,
    embedding vector NOT NULL
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'chunks'::regclass
               AND attname = 'embedding' AND atttypmod <> -1) THEN
        ALTER TABLE chunks ALTER COLUMN embedding TYPE vector;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS chunks_repository_idx ON chunks (repository_id);

CREATE TABLE IF NOT EXISTS exchanges (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    repository_id bigint NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    question text NOT NULL,
    answer text NOT NULL,
    sources jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS exchanges_repository_idx ON exchanges (repository_id, id);
