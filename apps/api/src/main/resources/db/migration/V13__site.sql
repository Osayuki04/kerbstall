CREATE TABLE site (
  business_id    uuid PRIMARY KEY REFERENCES business(id) ON DELETE CASCADE,
  theme          text NOT NULL DEFAULT 'studio' CHECK (theme IN ('studio','evening','market')),
  sections       jsonb NOT NULL DEFAULT '[{"type":"hero","enabled":true},{"type":"services","enabled":true},{"type":"gallery","enabled":true},{"type":"reviews","enabled":true},{"type":"about","enabled":true},{"type":"location","enabled":true}]',
  headline       text,
  custom_domain  text UNIQUE,
  domain_status  text NOT NULL DEFAULT 'none' CHECK (domain_status IN ('none','pending','active','failed')),
  domain_records jsonb,                         -- DNS records the owner must add
  cf_hostname_id text,
  published      boolean NOT NULL DEFAULT true,
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER site_touch BEFORE UPDATE ON site FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE story_link (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  code        text NOT NULL UNIQUE CHECK (code ~ '^[A-Za-z0-9]{4,12}$'),
  target      text NOT NULL CHECK (target IN ('drop','service','shop')),
  target_id   uuid,
  utm         jsonb NOT NULL DEFAULT '{}',
  clicks      int NOT NULL DEFAULT 0,
  orders      int NOT NULL DEFAULT 0,
  revenue     bigint NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX story_link_business_idx ON story_link (business_id);

CREATE TABLE client_note (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  body        text NOT NULL,
  author_id   uuid,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX client_note_idx ON client_note (business_id, customer_id);

CREATE TABLE client_tag (
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  tag         text NOT NULL,
  PRIMARY KEY (business_id, customer_id, tag)
);
