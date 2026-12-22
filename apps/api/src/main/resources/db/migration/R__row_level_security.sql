-- Re-run on every migrate (placeholder changes each time) so new tables never ship without RLS.
-- run at: ${flyway:timestamp}
-- RLS is on for every table with no policies, so Supabase's anon and authenticated keys read nothing.
-- All app traffic goes through Spring Boot, which connects as the table owner / service role.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename NOT IN ('flyway_schema_history','spatial_ref_sys') LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA ' || quote_ident(current_schema()) || ' FROM anon, authenticated';
    EXECUTE 'REVOKE ALL ON search_index FROM anon, authenticated';
  END IF;
END $$;
