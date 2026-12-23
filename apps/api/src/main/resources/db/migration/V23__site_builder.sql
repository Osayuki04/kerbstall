-- The site builder: a draft the owner edits and the published copy the public sees. Both are
-- {"template": ..., "brandColour": ..., "blocks": [{"id","type","enabled","props"}]}. Null until first saved;
-- until then the site is built from the older sections and headline columns.
ALTER TABLE site
  ADD COLUMN draft          jsonb,
  ADD COLUMN content        jsonb,
  ADD COLUMN published_at   timestamptz,
  ADD COLUMN draft_saved_at timestamptz;

-- A fourth template.
ALTER TABLE business DROP CONSTRAINT IF EXISTS business_theme_check;
ALTER TABLE business ADD CONSTRAINT business_theme_check CHECK (theme IN ('studio', 'evening', 'market', 'editorial'));

-- The palette moves to the black and white design system: black first, deeper colours after.
ALTER TABLE business ALTER COLUMN brand_colour SET DEFAULT '#0B0B0B';
UPDATE business SET brand_colour = CASE upper(brand_colour)
    WHEN '#4F6D35' THEN '#0B0B0B'
    WHEN '#1B1D18' THEN '#0B0B0B'
    WHEN '#3A5226' THEN '#2F4A2A'
    WHEN '#9A5A3C' THEN '#9A4F32'
    WHEN '#2E5E6E' THEN '#1F4E63'
    WHEN '#A0782C' THEN '#8A6418'
    ELSE brand_colour END;
