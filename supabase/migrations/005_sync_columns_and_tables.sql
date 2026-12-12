-- 005_sync_columns_and_tables.sql
-- Safe additive migration to support full app Supabase sync (no deletes, no drops).
-- Run in Supabase SQL Editor after 001-004.

-- Sales: store arat/wholesale fields used by the app (keeps existing columns intact)
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS base_amount numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS arat_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS arat_percent numeric(8,3) NOT NULL DEFAULT 0;
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS arat_amount numeric(14,2) NOT NULL DEFAULT 0;

-- Sale items: preserve size label entered in register
ALTER TABLE public.sale_items ADD COLUMN IF NOT EXISTS size_label text;

-- Malmunde (leftover stock held at shop) - separate from sales/stock movements
CREATE TABLE IF NOT EXISTS public.malmunde_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id),
  fish_type_id uuid NOT NULL REFERENCES public.fish_types(id),
  entry_date date NOT NULL DEFAULT current_date,
  size_label text,
  qty_kg numeric(12,3) NOT NULL DEFAULT 0 CHECK (qty_kg >= 0),
  rate_per_kg numeric(12,2) NOT NULL DEFAULT 0 CHECK (rate_per_kg >= 0),
  estimated_value numeric(14,2) NOT NULL DEFAULT 0 CHECK (estimated_value >= 0),
  status text NOT NULL DEFAULT 'on_hand',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_malmunde_shop_date ON public.malmunde_entries(shop_id, entry_date);
CREATE INDEX IF NOT EXISTS idx_malmunde_fish ON public.malmunde_entries(fish_type_id);
DO $$ BEGIN
  CREATE TRIGGER trg_malmunde_entries_updated_at BEFORE UPDATE ON public.malmunde_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Beopari / Supplier Khata (separate from customer udhar)
CREATE TABLE IF NOT EXISTS public.beopari_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  city text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_beopari_suppliers_name ON public.beopari_suppliers(name);
DO $$ BEGIN
  CREATE TRIGGER trg_beopari_suppliers_updated_at BEFORE UPDATE ON public.beopari_suppliers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.beopari_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_type text NOT NULL CHECK (entry_type IN ('maal','payment')),
  beopari_id uuid NOT NULL REFERENCES public.beopari_suppliers(id),
  shop_id uuid NOT NULL REFERENCES public.shops(id),
  fish_type_id uuid REFERENCES public.fish_types(id),
  date date NOT NULL DEFAULT current_date,
  peti_count numeric(12,2) NOT NULL DEFAULT 0,
  qty_kg numeric(12,3) NOT NULL DEFAULT 0,
  rate_per_kg numeric(12,2) NOT NULL DEFAULT 0,
  total_amount numeric(14,2) NOT NULL DEFAULT 0,
  amount numeric(14,2) NOT NULL DEFAULT 0,
  payment_method text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_beopari_entries_beopari_date ON public.beopari_entries(beopari_id, date);
CREATE INDEX IF NOT EXISTS idx_beopari_entries_shop ON public.beopari_entries(shop_id);
DO $$ BEGIN
  CREATE TRIGGER trg_beopari_entries_updated_at BEFORE UPDATE ON public.beopari_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- RLS (match existing app pattern: authenticated active app_users)
ALTER TABLE public.malmunde_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.beopari_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.beopari_entries ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY malmunde_select ON public.malmunde_entries FOR SELECT TO authenticated USING (public.is_app_user());
  CREATE POLICY malmunde_insert ON public.malmunde_entries FOR INSERT TO authenticated WITH CHECK (public.is_app_user());
  CREATE POLICY malmunde_update ON public.malmunde_entries FOR UPDATE TO authenticated USING (public.is_app_user()) WITH CHECK (public.is_app_user());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY beopari_suppliers_select ON public.beopari_suppliers FOR SELECT TO authenticated USING (public.is_app_user());
  CREATE POLICY beopari_suppliers_insert ON public.beopari_suppliers FOR INSERT TO authenticated WITH CHECK (public.is_app_user());
  CREATE POLICY beopari_suppliers_update ON public.beopari_suppliers FOR UPDATE TO authenticated USING (public.is_app_user()) WITH CHECK (public.is_app_user());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY beopari_entries_select ON public.beopari_entries FOR SELECT TO authenticated USING (public.is_app_user());
  CREATE POLICY beopari_entries_insert ON public.beopari_entries FOR INSERT TO authenticated WITH CHECK (public.is_app_user());
  CREATE POLICY beopari_entries_update ON public.beopari_entries FOR UPDATE TO authenticated USING (public.is_app_user()) WITH CHECK (public.is_app_user());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
