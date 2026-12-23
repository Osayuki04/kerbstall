-- Sign-in moves from Supabase phone codes to a username and password owned by the API.
-- app_user.id stays the primary key everywhere; it no longer mirrors Supabase auth.users.

ALTER TABLE app_user
  ADD COLUMN username          text,
  ADD COLUMN password_hash     text,
  ADD COLUMN password_changed_at timestamptz,
  ADD COLUMN email_verified_at timestamptz;

ALTER TABLE app_user ADD CONSTRAINT app_user_username_format
  CHECK (username IS NULL OR username ~ '^[a-z0-9][a-z0-9_.]{2,29}$');

-- Usernames are stored lower-case. Emails are compared without case, so two accounts can't share one.
CREATE UNIQUE INDEX app_user_username_key ON app_user (username);
CREATE UNIQUE INDEX app_user_email_lower_key ON app_user (lower(email)) WHERE email IS NOT NULL;

COMMENT ON COLUMN app_user.id IS 'Plug user id. Issued by the API at sign-up.';

-- Refresh tokens: only a SHA-256 of the token is kept. Each refresh replaces the token; a token used twice
-- means it was copied, and the whole family (one sign-in) is revoked.
CREATE TABLE auth_refresh_token (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid        NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  family_id    uuid        NOT NULL,
  token_hash   text        NOT NULL UNIQUE,
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz,
  replaced_by  uuid REFERENCES auth_refresh_token(id) ON DELETE SET NULL,
  user_agent   text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_refresh_token_user_idx ON auth_refresh_token (user_id);
CREATE INDEX auth_refresh_token_family_idx ON auth_refresh_token (family_id);

-- Password reset links: single use, short lived, hashed like refresh tokens.
CREATE TABLE password_reset (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  token_hash  text        NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX password_reset_user_idx ON password_reset (user_id);

ALTER TABLE auth_refresh_token ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_reset ENABLE ROW LEVEL SECURITY;
