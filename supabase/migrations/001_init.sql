-- 001_init.sql
-- Ray Fish Management System - core schema
-- Safe to run on a fresh Supabase project.

create extension if not exists pgcrypto;

-- Enums
do $$ begin
  create type public.shop_type as enum ('small', 'regular');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.shop_status as enum ('active', 'inactive');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_method as enum ('cash', 'jazzcash', 'easypaisa', 'bank_transfer', 'udhar');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_status as enum ('paid', 'partial', 'unpaid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.stock_movement_type as enum ('purchase', 'sale', 'wastage', 'adjustment', 'adjustment_remove', 'transfer_in', 'transfer_out');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.expense_category as enum ('transport', 'ice', 'electricity', 'rent', 'salaries', 'labour', 'food', 'other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.app_role as enum ('admin', 'manager', 'staff');
exception when duplicate_object then null; end $$;

-- Utility: updated_at trigger
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Shops (dynamic, no fixed limit)
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  shop_type public.shop_type not null default 'regular',
  address text,
  status public.shop_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shops_name_unique unique (name)
);
create trigger trg_shops_updated_at before update on public.shops
for each row execute function public.set_updated_at();

-- Fish types / varieties
create table if not exists public.fish_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  default_purchase_price numeric(12,2) not null default 0 check (default_purchase_price >= 0),
  default_sell_price numeric(12,2) not null default 0 check (default_sell_price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_fish_types_updated_at before update on public.fish_types
for each row execute function public.set_updated_at();

-- Staff
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  role_title text,
  default_shop_id uuid references public.shops(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_staff_shop on public.staff(default_shop_id);
create trigger trg_staff_updated_at before update on public.staff
for each row execute function public.set_updated_at();

-- Customers
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_customers_phone on public.customers(phone);
create trigger trg_customers_updated_at before update on public.customers
for each row execute function public.set_updated_at();

-- App users (profile for Supabase Auth users)
create table if not exists public.app_users (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role public.app_role not null default 'staff',
  shop_id uuid references public.shops(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_app_users_updated_at before update on public.app_users
for each row execute function public.set_updated_at();

-- Purchases (fish bought/received into stock)
create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),
  fish_type_id uuid not null references public.fish_types(id),
  purchase_date date not null default current_date,
  qty_kg numeric(12,3) not null check (qty_kg > 0),
  price_per_kg numeric(12,2) not null check (price_per_kg >= 0),
  total_cost numeric(14,2) not null check (total_cost >= 0),
  supplier_name text,
  notes text,
  created_by uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_purchases_shop_date on public.purchases(shop_id, purchase_date);
create index if not exists idx_purchases_fish on public.purchases(fish_type_id);
create trigger trg_purchases_updated_at before update on public.purchases
for each row execute function public.set_updated_at();

-- Sales (header)
create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),
  customer_id uuid references public.customers(id),
  staff_id uuid references public.staff(id),
  sale_date date not null default current_date,
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0),
  amount_due numeric(14,2) not null default 0 check (amount_due >= 0),
  payment_status public.payment_status not null default 'unpaid',
  notes text,
  created_by uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sales_paid_due_consistency check (amount_paid + amount_due = total_amount)
);
create index if not exists idx_sales_shop_date on public.sales(shop_id, sale_date);
create index if not exists idx_sales_customer on public.sales(customer_id);
create index if not exists idx_sales_staff on public.sales(staff_id);
create trigger trg_sales_updated_at before update on public.sales
for each row execute function public.set_updated_at();

-- Sale line items (supports multiple fish varieties in one sale)
create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  fish_type_id uuid not null references public.fish_types(id),
  qty_kg numeric(12,3) not null check (qty_kg > 0),
  rate_per_kg numeric(12,2) not null check (rate_per_kg >= 0),
  line_total numeric(14,2) not null check (line_total >= 0),
  cost_per_kg_at_sale numeric(12,2) not null default 0 check (cost_per_kg_at_sale >= 0),
  cost_total numeric(14,2) not null default 0 check (cost_total >= 0),
  created_at timestamptz not null default now()
);
create index if not exists idx_sale_items_sale on public.sale_items(sale_id);
create index if not exists idx_sale_items_fish on public.sale_items(fish_type_id);

-- Payments (split payments supported; also used for udhar collections)
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid references public.sales(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  shop_id uuid not null references public.shops(id),
  payment_date date not null default current_date,
  method public.payment_method not null,
  amount numeric(14,2) not null check (amount > 0),
  reference text,
  notes text,
  created_by uuid references public.app_users(id),
  created_at timestamptz not null default now()
);
create index if not exists idx_payments_shop_date on public.payments(shop_id, payment_date);
create index if not exists idx_payments_sale on public.payments(sale_id);
create index if not exists idx_payments_customer on public.payments(customer_id);

-- Customer dues / udhar ledger (one row per credit sale)
create table if not exists public.customer_dues (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id),
  sale_id uuid not null unique references public.sales(id) on delete cascade,
  shop_id uuid not null references public.shops(id),
  original_due numeric(14,2) not null check (original_due >= 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0),
  balance_due numeric(14,2) not null check (balance_due >= 0),
  status text not null default 'open' check (status in ('open','closed')),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_dues_balance_consistency check (amount_paid + balance_due = original_due)
);
create index if not exists idx_customer_dues_customer on public.customer_dues(customer_id);
create index if not exists idx_customer_dues_shop on public.customer_dues(shop_id);
create trigger trg_customer_dues_updated_at before update on public.customer_dues
for each row execute function public.set_updated_at();

-- Stock movements (shop-wise internal record; combined = sum across active shops)
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),
  fish_type_id uuid not null references public.fish_types(id),
  movement_type public.stock_movement_type not null,
  qty_kg numeric(12,3) not null check (qty_kg > 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  movement_date date not null default current_date,
  related_sale_id uuid references public.sales(id) on delete set null,
  related_purchase_id uuid references public.purchases(id) on delete set null,
  transfer_ref uuid, -- same ref used for transfer_out and transfer_in pair
  related_shop_id uuid references public.shops(id), -- counterpart shop for transfers
  notes text,
  created_by uuid references public.app_users(id),
  created_at timestamptz not null default now()
);
create index if not exists idx_stock_movements_shop_fish_date on public.stock_movements(shop_id, fish_type_id, movement_date);
create index if not exists idx_stock_movements_type on public.stock_movements(movement_type);
create index if not exists idx_stock_movements_transfer_ref on public.stock_movements(transfer_ref);

-- Expenses
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),
  category public.expense_category not null,
  amount numeric(14,2) not null check (amount > 0),
  expense_date date not null default current_date,
  payment_method public.payment_method not null default 'cash',
  description text,
  created_by uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_expenses_shop_date on public.expenses(shop_id, expense_date);
create index if not exists idx_expenses_category on public.expenses(category);
create trigger trg_expenses_updated_at before update on public.expenses
for each row execute function public.set_updated_at();

-- Audit logs (financial records preserved; changes tracked)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  record_id uuid,
  action text not null check (action in ('insert','update','delete')),
  old_data jsonb,
  new_data jsonb,
  changed_by uuid references public.app_users(id),
  changed_at timestamptz not null default now()
);
create index if not exists idx_audit_logs_table_record on public.audit_logs(table_name, record_id);
create index if not exists idx_audit_logs_changed_at on public.audit_logs(changed_at desc);
