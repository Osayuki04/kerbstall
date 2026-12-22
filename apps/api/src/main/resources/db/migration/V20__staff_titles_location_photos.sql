ALTER TABLE staff ADD COLUMN title text CHECK (length(title) <= 40);
ALTER TABLE location ADD COLUMN photo_url text;
