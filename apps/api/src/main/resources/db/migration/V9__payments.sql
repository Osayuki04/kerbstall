CREATE TABLE payment_account (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id         uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  provider            text NOT NULL CHECK (provider IN ('stripe','paystack','flutterwave')),
  provider_account_id text NOT NULL,
  status              text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','restricted','active','disabled')),
  payouts_enabled     boolean NOT NULL DEFAULT false,
  charges_enabled     boolean NOT NULL DEFAULT false,
  pay_by_bank_enabled boolean NOT NULL DEFAULT false,
  bank_last4          text,
  bank_name           text,
  payout_schedule     text NOT NULL DEFAULT 'daily',
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, provider),
  UNIQUE (provider, provider_account_id)
);
CREATE TRIGGER payment_account_touch BEFORE UPDATE ON payment_account FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE payment (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id   uuid NOT NULL REFERENCES business(id),
  customer_id   uuid REFERENCES app_user(id),
  payable_type  text NOT NULL CHECK (payable_type IN ('appointment','order','package','membership')),
  payable_id    uuid NOT NULL,
  purpose       text NOT NULL DEFAULT 'full' CHECK (purpose IN ('deposit','full','balance')),
  provider      text NOT NULL CHECK (provider IN ('stripe','paystack','flutterwave','cash')),
  method        text,                         -- card | pay_by_bank | bank_transfer | mobile_money | cash
  provider_ref  text,
  client_secret text,                         -- returned to the app to complete payment
  checkout_url  text,                         -- hosted checkout for Paystack / Flutterwave
  amount        bigint NOT NULL CHECK (amount >= 0),
  fee           bigint NOT NULL DEFAULT 0,    -- platform application fee
  provider_fee  bigint,
  refunded_amount bigint NOT NULL DEFAULT 0,
  currency      char(3) NOT NULL,
  status        text NOT NULL CHECK (status IN ('requires_action','succeeded','failed','refunded','partially_refunded','disputed')),
  failure_reason text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX payment_provider_ref_idx ON payment (provider, provider_ref) WHERE provider_ref IS NOT NULL;
CREATE INDEX payment_payable_idx ON payment (payable_type, payable_id);
CREATE INDEX payment_business_idx ON payment (business_id, created_at DESC);
CREATE TRIGGER payment_touch BEFORE UPDATE ON payment FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE refund (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id   uuid NOT NULL REFERENCES payment(id),
  amount       bigint NOT NULL CHECK (amount > 0),
  currency     char(3) NOT NULL,
  reason       text,
  provider_ref text,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed')),
  requested_by uuid,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refund_payment_idx ON refund (payment_id);
CREATE UNIQUE INDEX refund_provider_ref_idx ON refund (provider_ref) WHERE provider_ref IS NOT NULL;

CREATE TABLE payout (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid NOT NULL REFERENCES business(id),
  provider     text NOT NULL,
  provider_ref text NOT NULL,
  amount       bigint NOT NULL,
  currency     char(3) NOT NULL,
  status       text NOT NULL CHECK (status IN ('pending','in_transit','paid','failed','cancelled')),
  arrival_date date,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_ref)
);
CREATE INDEX payout_business_idx ON payout (business_id, created_at DESC);

-- Makes webhooks idempotent: a delivered event is processed at most once.
CREATE TABLE webhook_event (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider     text NOT NULL,
  event_id     text NOT NULL UNIQUE,
  type         text NOT NULL,
  payload      jsonb NOT NULL,
  received_at  timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  error        text,
  attempts     int NOT NULL DEFAULT 0
);
CREATE INDEX webhook_event_unprocessed_idx ON webhook_event (received_at) WHERE processed_at IS NULL;
