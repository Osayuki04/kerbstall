-- Search needs a few more facts per business: whether it travels to clients (the "Mobile" filter), the travel
-- radius, the time zone, a food "from" price, and whether it is verified.
DROP MATERIALIZED VIEW IF EXISTS search_index;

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
       b.logo_url,
       b.plan,
       b.timezone,
       b.verified_at IS NOT NULL AS verified,
       b.created_at,
       l.area_label,
       l.city,
       l.geog,
       l.lat,
       l.lng,
       l.mobile,
       l.travel_radius_km,
       LEAST((SELECT min(s.price) FROM service s WHERE s.business_id = b.id AND s.active),
             (SELECT min(p.price) FROM product p WHERE p.business_id = b.id AND p.active)) AS from_price,
       lower(b.name || ' ' || array_to_string(b.categories, ' ') || ' ' || coalesce(b.bio, '') || ' ' ||
             coalesce(l.area_label, '') || ' ' || coalesce(l.city, '') || ' ' ||
             coalesce((SELECT string_agg(s.name || ' ' || coalesce(s.category, ''), ' ') FROM service s WHERE s.business_id = b.id AND s.active), '') || ' ' ||
             coalesce((SELECT string_agg(p.name, ' ') FROM product p WHERE p.business_id = b.id AND p.active), '')) AS document
FROM business b
JOIN location l ON l.business_id = b.id AND l.is_main
WHERE b.status = 'live';

CREATE UNIQUE INDEX search_index_pk ON search_index (business_id);
CREATE INDEX search_index_name_trgm ON search_index USING gin (name gin_trgm_ops);
CREATE INDEX search_index_document_trgm ON search_index USING gin (document gin_trgm_ops);
CREATE INDEX search_index_geog ON search_index USING gist (geog);
CREATE INDEX search_index_categories ON search_index USING gin (categories);
CREATE INDEX search_index_country ON search_index (country, type);
