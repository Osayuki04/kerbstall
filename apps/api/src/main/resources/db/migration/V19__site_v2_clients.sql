-- The look (theme, brand colour, "Powered by plug") lives on business; site keeps layout and the custom domain.
ALTER TABLE site DROP COLUMN theme;
ALTER TABLE site
  ADD COLUMN domain_requested_at timestamptz,
  ADD COLUMN domain_checked_at   timestamptz,
  ADD COLUMN domain_error        text;
CREATE INDEX site_domain_pending_idx ON site (domain_checked_at) WHERE domain_status = 'pending';

-- Story links (B28) and QR posters (B29).
ALTER TABLE story_link DROP CONSTRAINT story_link_target_check;
ALTER TABLE story_link ADD CONSTRAINT story_link_target_check CHECK (target IN ('profile','drop','service','shop','product'));
ALTER TABLE story_link
  ADD COLUMN template      text NOT NULL DEFAULT 'profile' CHECK (template IN ('profile','menu','item','sold_out_soon','poster')),
  ADD COLUMN channel       text NOT NULL DEFAULT 'link' CHECK (channel IN ('snapchat','instagram','whatsapp','tiktok','link','qr')),
  ADD COLUMN bookings      int NOT NULL DEFAULT 0,
  ADD COLUMN last_click_at timestamptz;
-- Each order or booking counts once towards its link.
CREATE TABLE story_link_conversion (
  story_link_id uuid NOT NULL REFERENCES story_link(id) ON DELETE CASCADE,
  ref_type      text NOT NULL CHECK (ref_type IN ('order','appointment')),
  ref_id        uuid NOT NULL,
  value         bigint NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ref_type, ref_id)
);

-- The business's client book (B15, B34): app customers and walk-ins who only gave a phone number.
DROP TABLE client_note;
DROP TABLE client_tag;
CREATE TABLE client (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES app_user(id) ON DELETE SET NULL,
  name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  phone       text,
  email       text,
  notes       text CHECK (length(notes) <= 2000),
  tags        text[] NOT NULL DEFAULT '{}',
  source      text NOT NULL DEFAULT 'booking' CHECK (source IN ('booking','order','manual')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER client_touch BEFORE UPDATE ON client FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE UNIQUE INDEX client_customer_uq ON client (business_id, customer_id) WHERE customer_id IS NOT NULL;
CREATE UNIQUE INDEX client_phone_uq ON client (business_id, phone) WHERE phone IS NOT NULL;
CREATE INDEX client_name_trgm_idx ON client USING gin (lower(name) gin_trgm_ops);
