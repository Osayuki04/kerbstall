-- B13: businesses can review new bookings before accepting them. On by default (instant booking).
ALTER TABLE business ADD COLUMN auto_accept boolean NOT NULL DEFAULT true;
ALTER TABLE appointment ADD COLUMN accepted_at timestamptz;
UPDATE appointment SET accepted_at = confirmed_at WHERE confirmed_at IS NOT NULL;
CREATE INDEX appointment_awaiting_accept_idx ON appointment (business_id) WHERE status = 'confirmed' AND accepted_at IS NULL;
