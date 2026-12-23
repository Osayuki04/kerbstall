-- Google and Microsoft sign-in go through Supabase Auth. Each Supabase identity is linked to one Plug account.
CREATE TABLE auth_identity (
  provider    text NOT NULL,              -- 'supabase'
  subject     text NOT NULL,              -- the Supabase user id (the token's sub)
  user_id     uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  via         text,                       -- google, azure
  email       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  PRIMARY KEY (provider, subject)
);
CREATE INDEX auth_identity_user_idx ON auth_identity (user_id);
