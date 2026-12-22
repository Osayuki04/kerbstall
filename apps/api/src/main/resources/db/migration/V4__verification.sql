CREATE TABLE verification (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  business_id  uuid REFERENCES business(id) ON DELETE CASCADE,
  type         text NOT NULL CHECK (type IN ('phone','email','id_document','selfie','address','licence','food_registration','bank')),
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','needs_info')),
  provider     text,              -- stripe_identity | smile_id | supabase | manual | stripe | paystack | flutterwave
  provider_ref text,
  reviewer_id  uuid REFERENCES app_user(id),
  notes        text,
  documents    text[] NOT NULL DEFAULT '{}',   -- storage object paths
  details      jsonb  NOT NULL DEFAULT '{}',   -- e.g. licence kind, registration number
  submitted_at timestamptz NOT NULL DEFAULT now(),
  decided_at   timestamptz,
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX verification_business_idx ON verification (business_id, type);
CREATE INDEX verification_queue_idx ON verification (status, submitted_at) WHERE status IN ('pending','needs_info');
CREATE UNIQUE INDEX verification_provider_ref_idx ON verification (provider, provider_ref) WHERE provider_ref IS NOT NULL;
CREATE TRIGGER verification_touch BEFORE UPDATE ON verification FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
