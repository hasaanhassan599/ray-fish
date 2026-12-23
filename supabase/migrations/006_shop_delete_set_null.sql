-- 006_shop_delete_set_null.sql
-- Allow direct shop deletion while preserving linked financial/stock history.
-- Run in Supabase SQL Editor after 001-005. No data is deleted by this migration.

DO $$
DECLARE
  rec record;
BEGIN
  FOR rec IN
    SELECT c.conrelid::regclass AS tbl, c.conname AS con, a.attname AS col
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f'
      AND c.confrelid = 'public.shops'::regclass
      AND array_length(c.conkey, 1) = 1
      AND a.attname IN ('shop_id', 'default_shop_id', 'related_shop_id')
  LOOP
    IF rec.col = 'shop_id' THEN
      EXECUTE format('ALTER TABLE %s ALTER COLUMN shop_id DROP NOT NULL', rec.tbl);
    END IF;
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', rec.tbl, rec.con);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.shops(id) ON DELETE SET NULL', rec.tbl, rec.con, rec.col);
  END LOOP;
END $$;

-- Admin-only delete policies for tables added in 005.
DROP POLICY IF EXISTS malmunde_delete ON public.malmunde_entries;
CREATE POLICY malmunde_delete ON public.malmunde_entries FOR DELETE USING (public.is_admin());
DROP POLICY IF EXISTS beopari_entries_delete ON public.beopari_entries;
CREATE POLICY beopari_entries_delete ON public.beopari_entries FOR DELETE USING (public.is_admin());
