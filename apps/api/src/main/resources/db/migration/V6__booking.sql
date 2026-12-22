CREATE TABLE appointment (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  location_id  uuid NOT NULL REFERENCES location(id),
  staff_id     uuid NOT NULL REFERENCES staff(id),
  customer_id  uuid REFERENCES app_user(id),
  guest_name   text,                            -- manual bookings for clients without the app
  guest_phone  text,
  service_id   uuid NOT NULL REFERENCES service(id),
  addons       jsonb NOT NULL DEFAULT '[]',     -- [{"id":..,"name":..,"price":..,"durationMin":..}]
  start_at     timestamptz NOT NULL,
  end_at       timestamptz NOT NULL CHECK (end_at > start_at),  -- includes buffer
  during       tstzrange GENERATED ALWAYS AS (tstzrange(start_at, end_at, '[)')) STORED,
  status       text NOT NULL CHECK (status IN ('held','pending_payment','confirmed','completed','no_show','cancelled')),
  price        bigint NOT NULL,
  deposit      bigint NOT NULL DEFAULT 0,
  discount     bigint NOT NULL DEFAULT 0,
  amount_paid  bigint NOT NULL DEFAULT 0,
  currency     char(3) NOT NULL,
  discount_code_id uuid,
  package_purchase_id uuid,
  pay_in_person boolean NOT NULL DEFAULT false,
  notes        text,
  source       text NOT NULL CHECK (source IN ('marketplace','booking_page','story_link','manual')),
  story_link_id uuid,
  hold_expires_at timestamptz,
  cancelled_by text CHECK (cancelled_by IN ('customer','business','system')),
  cancel_reason text,
  rescheduled_from uuid REFERENCES appointment(id),
  confirmed_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (customer_id IS NOT NULL OR guest_name IS NOT NULL),
  -- Double booking is impossible at the database level.
  CONSTRAINT appointment_no_overlap EXCLUDE USING gist (staff_id WITH =, during WITH &&)
    WHERE (status IN ('held','pending_payment','confirmed'))
);
CREATE INDEX appointment_business_start_idx ON appointment (business_id, start_at);
CREATE INDEX appointment_customer_idx ON appointment (customer_id, start_at DESC);
CREATE INDEX appointment_hold_expiry_idx ON appointment (hold_expires_at) WHERE status IN ('held','pending_payment');
CREATE TRIGGER appointment_touch BEFORE UPDATE ON appointment FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
