-- Extensions. On Supabase these live in the "extensions" schema; CREATE ... IF NOT EXISTS is a no-op there.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Keeps updated_at current on every table that has one.
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- Idempotency keys for POSTs that create money or bookings (kept 24h, purged by a job).
CREATE TABLE idempotency_key (
  key           text        NOT NULL,
  user_id       uuid,
  request_hash  text        NOT NULL,
  status_code   int,
  response_body text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  PRIMARY KEY (key)
);
CREATE INDEX idempotency_key_expires_idx ON idempotency_key (expires_at);
