CREATE TABLE assistant_usage (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id   uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  user_id       uuid,
  feature       text NOT NULL CHECK (feature IN ('weekly_summary','describe','auto_reply','plan_week','chat')),
  model         text NOT NULL,
  input_tokens  int NOT NULL,
  output_tokens int NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assistant_usage_business_idx ON assistant_usage (business_id, created_at DESC);

CREATE TABLE assistant_summary (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  week_start  date NOT NULL,
  facts       jsonb NOT NULL,          -- the numbers the summary was written from
  body        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, week_start)
);

CREATE TABLE admin_audit (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id    uuid NOT NULL,
  action      text NOT NULL,
  target_type text NOT NULL,
  target_id   uuid NOT NULL,
  notes       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
