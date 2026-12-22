CREATE TABLE app_user (
  id                 uuid PRIMARY KEY,               -- = Supabase auth.users.id
  phone              text UNIQUE,
  email              text UNIQUE,
  name               text,
  avatar_url         text,
  country            char(2)     NOT NULL DEFAULT 'GB' CHECK (country IN ('GB','NG','GH')),
  default_mode       text        NOT NULL DEFAULT 'customer' CHECK (default_mode IN ('customer','business')),
  interests          text[]      NOT NULL DEFAULT '{}',
  home_lat           double precision,
  home_lng           double precision,
  stripe_customer_id text,
  marketing_opt_in   boolean     NOT NULL DEFAULT false,
  deleted_at         timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER app_user_touch BEFORE UPDATE ON app_user FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE user_role (
  user_id    uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('customer','business_owner','staff','admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role)
);

CREATE TABLE device_token (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  token      text NOT NULL UNIQUE,            -- ExponentPushToken[...]
  platform   text NOT NULL CHECK (platform IN ('ios','android','web')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX device_token_user_idx ON device_token (user_id);

CREATE TABLE notification_pref (
  user_id   uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  channel   text NOT NULL CHECK (channel IN ('sms','email','push','whatsapp')),
  topic     text NOT NULL,                     -- reminders | orders | offers | messages
  enabled   boolean NOT NULL DEFAULT true,
  PRIMARY KEY (user_id, channel, topic)
);
