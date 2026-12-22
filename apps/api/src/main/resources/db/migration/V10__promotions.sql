CREATE TABLE discount_code (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  code        text NOT NULL CHECK (code ~ '^[A-Z0-9]{3,20}$'),
  type        text NOT NULL CHECK (type IN ('percent','fixed')),
  value       bigint NOT NULL CHECK (value > 0),
  min_spend   bigint NOT NULL DEFAULT 0,
  applies_to  text NOT NULL DEFAULT 'all' CHECK (applies_to IN ('all','services','food','products')),
  audience    text NOT NULL DEFAULT 'everyone' CHECK (audience IN ('everyone','first_visit','followers')),
  starts_at   timestamptz NOT NULL DEFAULT now(),
  ends_at     timestamptz,
  max_uses    int,
  uses        int NOT NULL DEFAULT 0,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, code),
  CHECK (type <> 'percent' OR value <= 100),
  CHECK (max_uses IS NULL OR uses <= max_uses)
);

CREATE TABLE discount_redemption (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  discount_code_id uuid NOT NULL REFERENCES discount_code(id) ON DELETE CASCADE,
  customer_id      uuid,
  payable_type     text NOT NULL,
  payable_id       uuid NOT NULL,
  amount           bigint NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (discount_code_id, payable_type, payable_id)
);

-- Codes a customer saved through "Add a code" (C32).
CREATE TABLE saved_code (
  customer_id      uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  discount_code_id uuid NOT NULL REFERENCES discount_code(id) ON DELETE CASCADE,
  created_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, discount_code_id)
);

CREATE TABLE package (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text,
  service_id  uuid NOT NULL REFERENCES service(id),
  sessions    int NOT NULL CHECK (sessions > 0),
  price       bigint NOT NULL CHECK (price >= 0),
  currency    char(3) NOT NULL,
  valid_days  int NOT NULL DEFAULT 180,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE package_purchase (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id    uuid NOT NULL REFERENCES package(id),
  customer_id   uuid NOT NULL REFERENCES app_user(id),
  sessions_left int NOT NULL CHECK (sessions_left >= 0),
  status        text NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment','active','used','expired','refunded')),
  expires_at    timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX package_purchase_customer_idx ON package_purchase (customer_id);

CREATE TABLE membership_plan (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text,
  interval    text NOT NULL CHECK (interval IN ('week','month')),
  price       bigint NOT NULL CHECK (price > 0),
  currency    char(3) NOT NULL,
  includes    jsonb NOT NULL DEFAULT '{}',  -- {"serviceIds":[...],"sessionsPerInterval":2,"discountPercent":10}
  provider_price_id text,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE membership (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id              uuid NOT NULL REFERENCES app_user(id),
  plan_id                  uuid NOT NULL REFERENCES membership_plan(id),
  status                   text NOT NULL CHECK (status IN ('pending','active','past_due','cancelled')),
  provider_subscription_id text UNIQUE,
  sessions_used            int NOT NULL DEFAULT 0,
  current_period_end       timestamptz,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX membership_customer_idx ON membership (customer_id);
