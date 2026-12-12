-- 004_customers_archive.sql
-- Safe archive flag for Customer Udhar (no hard delete of financial/history records).
-- Run in Supabase SQL Editor if this column is missing.

ALTER TABLE public.customers
ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false;

-- Optional but useful for filtering active/archived customers.
CREATE INDEX IF NOT EXISTS idx_customers_is_archived ON public.customers(is_archived);
