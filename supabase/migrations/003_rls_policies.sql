-- 003_rls_policies.sql
-- Row Level Security.
-- Approach: authenticated users with an active app_users row can use the app.
-- Admins can manage everything; managers/staff have read access + write access
-- through the app. (Simple, safe default for a small business; tighten later if needed.)

-- Helper: is current user an active app user?
create or replace function public.is_app_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.app_users au
    where au.id = auth.uid() and au.is_active = true
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.app_users au
    where au.id = auth.uid() and au.is_active = true and au.role = 'admin'
  );
$$;

-- Enable RLS
alter table public.shops enable row level security;
alter table public.fish_types enable row level security;
alter table public.staff enable row level security;
alter table public.customers enable row level security;
alter table public.app_users enable row level security;
alter table public.purchases enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.payments enable row level security;
alter table public.customer_dues enable row level security;
alter table public.stock_movements enable row level security;
alter table public.expenses enable row level security;
alter table public.audit_logs enable row level security;

-- Generic policies for business tables: any active app user can read/write.
-- (Financial records are preserved by app logic + no-delete UI; deletes restricted to admin.)
do $$ 
declare t text;
tables text[] := array['shops','fish_types','staff','customers','purchases','sales','sale_items','payments','customer_dues','stock_movements','expenses'];
begin
  foreach t in array tables loop
    execute format('drop policy if exists %I_select on public.%I', t||'_select', t);
    execute format('drop policy if exists %I_insert on public.%I', t||'_insert', t);
    execute format('drop policy if exists %I_update on public.%I', t||'_update', t);
    execute format('drop policy if exists %I_delete on public.%I', t||'_delete', t);
    execute format('create policy %I_select on public.%I for select using (public.is_app_user())', t||'_select', t);
    execute format('create policy %I_insert on public.%I for insert with check (public.is_app_user())', t||'_insert', t);
    execute format('create policy %I_update on public.%I for update using (public.is_app_user()) with check (public.is_app_user())', t||'_update', t);
    execute format('create policy %I_delete on public.%I for delete using (public.is_admin())', t||'_delete', t);
  end loop;
end $$;

-- app_users: users can read own profile; admins can read/write all
drop policy if exists app_users_select_self on public.app_users;
create policy app_users_select_self on public.app_users for select
  using (auth.uid() = id or public.is_admin());
drop policy if exists app_users_insert_admin on public.app_users;
create policy app_users_insert_admin on public.app_users for insert
  with check (public.is_admin() or auth.uid() = id);
drop policy if exists app_users_update_self on public.app_users;
create policy app_users_update_self on public.app_users for update
  using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

-- audit_logs: read for app users, insert by app users, no update/delete
drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select using (public.is_app_user());
drop policy if exists audit_logs_insert on public.audit_logs;
create policy audit_logs_insert on public.audit_logs for insert with check (public.is_app_user());

-- Storage/note: views inherit table RLS of underlying tables for invoker queries.
-- Grant usage to authenticated
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on all tables in schema public to anon; -- limited; RLS will block
grant usage, select on all sequences in schema public to authenticated;
