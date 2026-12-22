CREATE TABLE review (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id    uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  customer_id    uuid NOT NULL REFERENCES app_user(id),
  appointment_id uuid UNIQUE REFERENCES appointment(id),
  order_id       uuid UNIQUE REFERENCES orders(id),
  rating         smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body           text,
  photos         text[] NOT NULL DEFAULT '{}',
  reply          text,
  replied_at     timestamptz,
  hidden         boolean NOT NULL DEFAULT false,  -- moderation
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK ((appointment_id IS NULL) <> (order_id IS NULL))
);
CREATE INDEX review_business_idx ON review (business_id, created_at DESC);

CREATE TABLE favourite (
  customer_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, business_id)
);

-- Followers are notified when a new drop goes live.
CREATE TABLE follow (
  customer_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES business(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, business_id)
);
CREATE INDEX follow_business_idx ON follow (business_id);

CREATE TABLE report (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES app_user(id),
  target_type text NOT NULL CHECK (target_type IN ('business','review','message','user')),
  target_id   uuid NOT NULL,
  reason      text NOT NULL,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','actioned','dismissed')),
  resolved_by uuid,
  resolution  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX report_open_idx ON report (status, created_at);

-- Search index: one row per live business at its main location. Refreshed by a scheduled job.
CREATE MATERIALIZED VIEW search_index AS
SELECT b.id            AS business_id,
       b.slug,
       b.name,
       b.type,
       b.categories,
       b.country,
       b.currency,
       b.rating_avg,
       b.rating_count,
       b.cover_url,
       b.plan,
       l.area_label,
       l.city,
       l.geog,
       l.lat,
       l.lng,
       (SELECT min(s.price) FROM service s WHERE s.business_id = b.id AND s.active) AS from_price,
       lower(b.name || ' ' || array_to_string(b.categories, ' ') || ' ' || coalesce(b.bio, '') || ' ' ||
             coalesce((SELECT string_agg(s.name, ' ') FROM service s WHERE s.business_id = b.id AND s.active), '') || ' ' ||
             coalesce((SELECT string_agg(p.name, ' ') FROM product p WHERE p.business_id = b.id AND p.active), '')) AS document
FROM business b
JOIN location l ON l.business_id = b.id AND l.is_main
WHERE b.status = 'live';

CREATE UNIQUE INDEX search_index_pk ON search_index (business_id);
CREATE INDEX search_index_name_trgm ON search_index USING gin (name gin_trgm_ops);
CREATE INDEX search_index_document_trgm ON search_index USING gin (document gin_trgm_ops);
CREATE INDEX search_index_geog ON search_index USING gist (geog);
CREATE INDEX search_index_categories ON search_index USING gin (categories);
