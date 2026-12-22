CREATE TABLE food_drop (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id        uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  location_id        uuid REFERENCES location(id),
  title              text NOT NULL,
  description        text,
  drop_date          date NOT NULL,
  order_cutoff       timestamptz NOT NULL,
  collection_start   timestamptz NOT NULL,
  collection_end     timestamptz NOT NULL CHECK (collection_end > collection_start),
  collection_window  tstzrange GENERATED ALWAYS AS (tstzrange(collection_start, collection_end, '[)')) STORED,
  delivery_enabled   boolean NOT NULL DEFAULT false,
  delivery_radius_km numeric(5,1),
  delivery_fee       bigint NOT NULL DEFAULT 0,
  currency           char(3) NOT NULL,
  cover_url          text,
  status             text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','live','closed')),
  published_at       timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (order_cutoff <= collection_end)
);
CREATE INDEX food_drop_business_idx ON food_drop (business_id, drop_date DESC);
CREATE INDEX food_drop_live_idx ON food_drop (status, order_cutoff) WHERE status = 'live';
CREATE TRIGGER food_drop_touch BEFORE UPDATE ON food_drop FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE drop_item (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drop_id    uuid NOT NULL REFERENCES food_drop(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES product(id),
  qty_total  int NOT NULL CHECK (qty_total >= 0),
  qty_left   int NOT NULL CHECK (qty_left >= 0),   -- never below zero
  price      bigint,                                -- override of product.price for this drop
  CHECK (qty_left <= qty_total),
  UNIQUE (drop_id, product_id)
);

CREATE TABLE fulfilment_slot (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drop_id      uuid REFERENCES food_drop(id) ON DELETE CASCADE,
  business_id  uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  start_at     timestamptz NOT NULL,
  end_at       timestamptz NOT NULL CHECK (end_at > start_at),
  slot_window  tstzrange GENERATED ALWAYS AS (tstzrange(start_at, end_at, '[)')) STORED,
  type         text NOT NULL CHECK (type IN ('collection','delivery')),
  max_orders   int NOT NULL CHECK (max_orders > 0),
  orders_count int NOT NULL DEFAULT 0,
  CHECK (orders_count >= 0 AND orders_count <= max_orders)
);
CREATE INDEX fulfilment_slot_drop_idx ON fulfilment_slot (drop_id, start_at);
CREATE INDEX fulfilment_slot_business_idx ON fulfilment_slot (business_id, start_at);

CREATE TABLE orders (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number           bigint GENERATED ALWAYS AS IDENTITY,  -- human friendly "#1042"
  business_id      uuid NOT NULL REFERENCES business(id),
  customer_id      uuid REFERENCES app_user(id),
  guest_name       text,
  guest_phone      text,
  drop_id          uuid REFERENCES food_drop(id),
  slot_id          uuid REFERENCES fulfilment_slot(id),
  location_id      uuid REFERENCES location(id),
  type             text NOT NULL CHECK (type IN ('collection','delivery')),
  address          jsonb,                                -- {"line1","line2","city","postcode","lat","lng","notes"}
  status           text NOT NULL CHECK (status IN ('pending_payment','paid','preparing','ready','out_for_delivery','completed','cancelled','refunded')),
  subtotal         bigint NOT NULL,
  discount         bigint NOT NULL DEFAULT 0,
  delivery_fee     bigint NOT NULL DEFAULT 0,
  total            bigint NOT NULL CHECK (total >= 0),
  currency         char(3) NOT NULL,
  discount_code_id uuid,
  source           text NOT NULL DEFAULT 'marketplace' CHECK (source IN ('marketplace','booking_page','story_link','manual')),
  story_link_id    uuid,
  notes            text,
  pay_in_person    boolean NOT NULL DEFAULT false,
  expires_at       timestamptz,                          -- pending_payment timeout (15 minutes)
  paid_at          timestamptz,
  ready_at         timestamptz,
  completed_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (customer_id IS NOT NULL OR guest_phone IS NOT NULL),
  CHECK (type <> 'delivery' OR address IS NOT NULL)
);
CREATE INDEX orders_business_idx ON orders (business_id, created_at DESC);
CREATE INDEX orders_customer_idx ON orders (customer_id, created_at DESC);
CREATE INDEX orders_drop_idx ON orders (drop_id);
CREATE INDEX orders_expiry_idx ON orders (expires_at) WHERE status = 'pending_payment';
CREATE TRIGGER orders_touch BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE order_line (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id  uuid NOT NULL REFERENCES product(id),
  variant_id  uuid REFERENCES product_variant(id),
  drop_item_id uuid REFERENCES drop_item(id),
  name        text NOT NULL,                   -- snapshot at purchase time
  addons      jsonb NOT NULL DEFAULT '[]',
  qty         int NOT NULL CHECK (qty > 0),
  unit_price  bigint NOT NULL CHECK (unit_price >= 0)
);
CREATE INDEX order_line_order_idx ON order_line (order_id);
