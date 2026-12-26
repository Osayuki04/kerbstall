-- What visitors send from a site's contact form and email sign-up. The owner reads them in the site dashboard.
-- Row level security comes from R__row_level_security.sql, like every other table.
CREATE TABLE site_message (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('contact', 'signup')),
  name        text CHECK (char_length(name) <= 80),
  email       text CHECK (char_length(email) <= 254),
  phone       text CHECK (char_length(phone) <= 32),
  message     text CHECK (char_length(message) <= 2000),
  page        text CHECK (char_length(page) <= 40),     -- the page it was sent from; null for the home page
  created_at  timestamptz NOT NULL DEFAULT now(),
  read_at     timestamptz
);
CREATE INDEX site_message_business_idx ON site_message (business_id, created_at DESC);
-- Signing up twice with the same email keeps one row.
CREATE UNIQUE INDEX site_message_signup_once ON site_message (business_id, lower(email)) WHERE kind = 'signup';
