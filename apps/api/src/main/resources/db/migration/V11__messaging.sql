CREATE TABLE conversation (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id      uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  customer_id      uuid REFERENCES app_user(id),
  contact_name     text,                      -- WhatsApp / booking-page contacts without an account
  contact_phone    text,
  channel          text NOT NULL CHECK (channel IN ('plug','booking_page','whatsapp')),
  last_message_at  timestamptz NOT NULL DEFAULT now(),
  last_message_preview text,
  last_inbound_at  timestamptz,               -- WhatsApp 24-hour session window starts here
  unread_business  int NOT NULL DEFAULT 0,
  unread_customer  int NOT NULL DEFAULT 0,
  archived         boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (customer_id IS NOT NULL OR contact_phone IS NOT NULL)
);
CREATE UNIQUE INDEX conversation_customer_uniq ON conversation (business_id, customer_id, channel) WHERE customer_id IS NOT NULL;
CREATE UNIQUE INDEX conversation_contact_uniq ON conversation (business_id, contact_phone, channel) WHERE customer_id IS NULL;
CREATE INDEX conversation_business_idx ON conversation (business_id, last_message_at DESC);
CREATE INDEX conversation_customer_idx ON conversation (customer_id, last_message_at DESC);

CREATE TABLE message (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id    uuid NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  sender             text NOT NULL CHECK (sender IN ('business','customer','system')),
  sender_user_id     uuid,
  body               text,
  attachments        jsonb NOT NULL DEFAULT '[]',
  channel_message_id text,
  delivery_status    text NOT NULL DEFAULT 'sent' CHECK (delivery_status IN ('queued','sent','delivered','read','failed')),
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX message_conversation_idx ON message (conversation_id, created_at DESC);
CREATE UNIQUE INDEX message_channel_id_uniq ON message (channel_message_id) WHERE channel_message_id IS NOT NULL;

CREATE TABLE automation (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('appointment_reminder_24h','order_ready','abandoned_booking_1h','receipt_sms_email','review_request_3h','rebook_reminder_6w')),
  enabled     boolean NOT NULL DEFAULT true,
  settings    jsonb NOT NULL DEFAULT '{}',   -- {"channels":["sms","push"],"template":"..."}
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, kind)
);

CREATE TABLE notification_log (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid,
  business_id  uuid,
  recipient    text,                         -- masked phone/email for support
  channel      text NOT NULL CHECK (channel IN ('sms','email','push','whatsapp')),
  template     text NOT NULL,
  ref_type     text,
  ref_id       uuid,
  dedupe_key   text UNIQUE,                  -- stops the same reminder being sent twice
  status       text NOT NULL CHECK (status IN ('queued','sent','delivered','failed','skipped')),
  provider_ref text,
  error        text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_log_user_idx ON notification_log (user_id, created_at DESC);

-- In-app notification feed (C19).
CREATE TABLE notification (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  kind       text NOT NULL,
  title      text NOT NULL,
  body       text NOT NULL,
  data       jsonb NOT NULL DEFAULT '{}',
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_user_idx ON notification (user_id, created_at DESC);

CREATE TABLE quick_reply (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  title       text NOT NULL,
  body        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
