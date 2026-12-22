CREATE TABLE service (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id   uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  name          text NOT NULL,
  description   text,
  category      text,
  duration_min  int  NOT NULL CHECK (duration_min BETWEEN 5 AND 1440),
  buffer_min    int  NOT NULL DEFAULT 0 CHECK (buffer_min BETWEEN 0 AND 240),
  price         bigint NOT NULL CHECK (price >= 0),
  currency      char(3) NOT NULL,
  price_from    boolean NOT NULL DEFAULT false,
  deposit_type  text NOT NULL DEFAULT 'none' CHECK (deposit_type IN ('none','fixed','percent')),
  deposit_value bigint NOT NULL DEFAULT 0 CHECK (deposit_value >= 0),
  photos        text[] NOT NULL DEFAULT '{}',
  sort_order    int NOT NULL DEFAULT 0,
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (deposit_type <> 'percent' OR deposit_value <= 100)
);
CREATE INDEX service_business_idx ON service (business_id) WHERE active;
CREATE INDEX service_name_trgm ON service USING gin (name gin_trgm_ops);
CREATE TRIGGER service_touch BEFORE UPDATE ON service FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE product (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('food','item')),
  name        text NOT NULL,
  description text,
  price       bigint NOT NULL CHECK (price >= 0),
  cost        bigint CHECK (cost >= 0),
  currency    char(3) NOT NULL,
  photos      text[] NOT NULL DEFAULT '{}',
  allergens   text[] NOT NULL DEFAULT '{}',
  dietary     text[] NOT NULL DEFAULT '{}',   -- vegan, halal, gluten_free ...
  track_stock boolean NOT NULL DEFAULT true,
  sku         text,
  sort_order  int NOT NULL DEFAULT 0,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, sku)
);
CREATE INDEX product_business_idx ON product (business_id) WHERE active;
CREATE INDEX product_name_trgm ON product USING gin (name gin_trgm_ops);
CREATE TRIGGER product_touch BEFORE UPDATE ON product FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE product_variant (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  name        text NOT NULL,                  -- "Large", "Box of 6"
  price_delta bigint NOT NULL DEFAULT 0,
  sku         text,
  sort_order  int NOT NULL DEFAULT 0,
  active      boolean NOT NULL DEFAULT true
);
CREATE INDEX product_variant_product_idx ON product_variant (product_id);

CREATE TABLE addon (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  name        text NOT NULL,
  price       bigint NOT NULL CHECK (price >= 0),
  duration_min int NOT NULL DEFAULT 0,        -- extra time for service add-ons
  service_ids uuid[] NOT NULL DEFAULT '{}',
  product_ids uuid[] NOT NULL DEFAULT '{}',
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX addon_business_idx ON addon (business_id);

CREATE TABLE bundle (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text,
  items       jsonb NOT NULL,                 -- [{"type":"service|product","id":"...","qty":1}]
  price       bigint NOT NULL CHECK (price >= 0),
  saving      bigint NOT NULL DEFAULT 0,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bundle_business_idx ON bundle (business_id);
