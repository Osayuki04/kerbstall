-- notification_log doubles as an outbox: a row is written (deduplicated) when a message is decided on, and sent
-- right after the commit or, for delayed messages, by the dispatcher job once send_at has passed.
ALTER TABLE notification_log
  ADD COLUMN send_at  timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN payload  jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN attempts int NOT NULL DEFAULT 0,
  ADD COLUMN sent_at  timestamptz;
CREATE INDEX notification_log_due_idx ON notification_log (send_at) WHERE status = 'queued';
CREATE INDEX notification_log_ref_idx ON notification_log (ref_type, ref_id);
