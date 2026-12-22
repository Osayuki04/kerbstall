CREATE TABLE business (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id            uuid NOT NULL REFERENCES app_user(id),
  slug                text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$'),
  name                text NOT NULL,
  type                text NOT NULL CHECK (type IN ('service','food','products','mixed')),
  setup               text NOT NULL DEFAULT 'solo' CHECK (setup IN ('solo','team','multi_location')),
  categories          text[] NOT NULL DEFAULT '{}',
  bio                 text,
  phone               text,
  email               text,
  instagram           text,
  country             char(2) NOT NULL CHECK (country IN ('GB','NG','GH')),
  currency            char(3) NOT NULL CHECK (currency IN ('GBP','NGN','GHS')),
  timezone            text NOT NULL DEFAULT 'Europe/London',
  status              text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','live','suspended')),
  plan                text NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro')),
  tab_layout          text NOT NULL DEFAULT 'auto' CHECK (tab_layout IN ('auto','services','food')),
  hygiene_rating      smallint CHECK (hygiene_rating BETWEEN 0 AND 5),
  food_reg_number     text,
  food_reg_council    text,
  allergen_info_confirmed boolean NOT NULL DEFAULT false,
  brand_colour        char(7) NOT NULL DEFAULT '#4F6D35' CHECK (brand_colour ~ '^#[0-9A-Fa-f]{6}$'),
  theme               text NOT NULL DEFAULT 'studio' CHECK (theme IN ('studio','evening','market')),
  show_powered_by     boolean NOT NULL DEFAULT true,
  cover_url           text,
  logo_url            text,
  photos              text[] NOT NULL DEFAULT '{}',
  cancellation_policy jsonb NOT NULL DEFAULT '{"freeCancelHours":24,"keepDepositInside":true,"noShowKeepsDeposit":true}',
  deposit_rule        jsonb NOT NULL DEFAULT '{"type":"service"}',
  min_notice_minutes  int  NOT NULL DEFAULT 120,
  max_advance_days    int  NOT NULL DEFAULT 60,
  cash_enabled        boolean NOT NULL DEFAULT false,
  rating_avg          numeric(3,2) NOT NULL DEFAULT 0,
  rating_count        int NOT NULL DEFAULT 0,
  reply_minutes       int,
  verified_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX business_owner_idx ON business (owner_id);
CREATE INDEX business_status_idx ON business (status);
CREATE TRIGGER business_touch BEFORE UPDATE ON business FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE location (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  name            text NOT NULL,
  address_line1   text,
  address_line2   text,
  city            text,
  postcode        text,
  country         char(2) NOT NULL,
  area_label      text,                           -- e.g. "Jewellery Quarter" (shown publicly; exact address after booking)
  lat             double precision NOT NULL,
  lng             double precision NOT NULL,
  geog            geography(Point,4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography) STORED,
  timezone        text NOT NULL DEFAULT 'Europe/London',
  mobile          boolean NOT NULL DEFAULT false, -- business travels to client
  travel_radius_km numeric(5,1),
  is_main         boolean NOT NULL DEFAULT false,
  shared_services boolean NOT NULL DEFAULT true,
  shared_clients  boolean NOT NULL DEFAULT true,
  separate_stock  boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX location_business_idx ON location (business_id);
CREATE INDEX location_geog_idx ON location USING gist (geog);
CREATE UNIQUE INDEX location_one_main ON location (business_id) WHERE is_main;

CREATE TABLE staff (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  user_id      uuid REFERENCES app_user(id),      -- null until the invite is accepted
  location_id  uuid REFERENCES location(id) ON DELETE SET NULL,
  display_name text NOT NULL,
  role         text NOT NULL DEFAULT 'staff' CHECK (role IN ('owner','manager','staff')),
  permissions  jsonb NOT NULL DEFAULT '{"own_calendar":true,"all_bookings":false,"payouts":false,"edit_services":false}',
  services     uuid[] NOT NULL DEFAULT '{}',
  colour       char(7),
  active       boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, user_id)
);
CREATE INDEX staff_user_idx ON staff (user_id);

CREATE TABLE staff_invite (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id    uuid NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  phone       text,
  email       text,
  token       text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  accepted_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE opening_hours (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid REFERENCES location(id) ON DELETE CASCADE,
  staff_id    uuid REFERENCES staff(id) ON DELETE CASCADE,
  weekday     smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),  -- ISO: 1 = Monday
  start_time  time NOT NULL,
  end_time    time NOT NULL,                                       -- end <= start means the shift runs past midnight
  CHECK ((location_id IS NULL) <> (staff_id IS NULL))
);
CREATE INDEX opening_hours_location_idx ON opening_hours (location_id);
CREATE INDEX opening_hours_staff_idx ON opening_hours (staff_id);

CREATE TABLE time_off (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id   uuid NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  start_at   timestamptz NOT NULL,
  end_at     timestamptz NOT NULL CHECK (end_at > start_at),
  period     tstzrange GENERATED ALWAYS AS (tstzrange(start_at, end_at, '[)')) STORED,
  reason     text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX time_off_staff_period_idx ON time_off USING gist (staff_id, period);
