-- AI apps (Claude, ChatGPT and others) that design a business's site through the MCP connector.
-- Row level security comes from R__row_level_security.sql, like every other table.

-- Apps register themselves (OAuth dynamic client registration). They are public clients: PKCE, no secret.
CREATE TABLE oauth_client (
  client_id     text PRIMARY KEY,
  client_name   text NOT NULL CHECK (char_length(client_name) <= 100),
  redirect_uris text[] NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- One row per approval: a person let an app edit one business's site. Tokens are stored only as SHA-256 hashes.
CREATE TABLE ai_connection (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id        text NOT NULL REFERENCES oauth_client(client_id) ON DELETE CASCADE,
  user_id          uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  business_id      uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  access_hash      text NOT NULL UNIQUE,
  access_expires   timestamptz NOT NULL,
  refresh_hash     text NOT NULL UNIQUE,
  refresh_expires  timestamptz NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_used_at     timestamptz,
  revoked_at       timestamptz
);
CREATE INDEX ai_connection_business_idx ON ai_connection (business_id, created_at DESC);
