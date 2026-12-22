CREATE TABLE stock_level (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  variant_id  uuid REFERENCES product_variant(id) ON DELETE CASCADE,
  location_id uuid REFERENCES location(id) ON DELETE CASCADE,  -- null when stock is shared across locations
  qty         int NOT NULL CHECK (qty >= 0),
  low_at      int NOT NULL DEFAULT 3,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX stock_level_uniq ON stock_level (product_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid), COALESCE(location_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE TRIGGER stock_level_touch BEFORE UPDATE ON stock_level FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Audit log for every stock change.
CREATE TABLE stock_movement (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  product_id  uuid REFERENCES product(id) ON DELETE CASCADE,
  supply_id   uuid,
  location_id uuid,
  delta       int NOT NULL,
  reason      text NOT NULL CHECK (reason IN ('sale','restock','adjust','waste','refund')),
  ref_id      uuid,
  created_by  uuid,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (product_id IS NOT NULL OR supply_id IS NOT NULL)
);
CREATE INDEX stock_movement_product_idx ON stock_movement (product_id, created_at DESC);

CREATE TABLE supply (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  name        text NOT NULL,
  unit        text NOT NULL,                  -- g | kg | ml | l | pcs | pack
  qty_on_hand numeric(12,3) NOT NULL DEFAULT 0,
  low_at      numeric(12,3) NOT NULL DEFAULT 0,
  cost_per_unit bigint,                       -- minor units per unit, for margin
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX supply_business_idx ON supply (business_id);
CREATE TRIGGER supply_touch BEFORE UPDATE ON supply FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
ALTER TABLE stock_movement ADD CONSTRAINT stock_movement_supply_fk FOREIGN KEY (supply_id) REFERENCES supply(id) ON DELETE CASCADE;

CREATE TABLE recipe_line (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id   uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  supply_id    uuid NOT NULL REFERENCES supply(id) ON DELETE CASCADE,
  qty_per_unit numeric(12,3) NOT NULL CHECK (qty_per_unit > 0),
  UNIQUE (product_id, supply_id)
);
