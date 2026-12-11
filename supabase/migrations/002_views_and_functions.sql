-- 002_views_and_functions.sql
-- Reporting views & helper functions

-- Stock balance per shop per fish (internal shop-wise stock)
create or replace view public.v_stock_balance_shop as
select
  sm.shop_id,
  s.name as shop_name,
  s.status as shop_status,
  sm.fish_type_id,
  ft.name as fish_name,
  round(sum(
    case
      when sm.movement_type in ('purchase','transfer_in','adjustment') then sm.qty_kg
      when sm.movement_type in ('sale','wastage','adjustment_remove','transfer_out') then -sm.qty_kg
      else 0
    end
  )::numeric, 3) as stock_kg
from public.stock_movements sm
join public.shops s on s.id = sm.shop_id
join public.fish_types ft on ft.id = sm.fish_type_id
group by sm.shop_id, s.name, s.status, sm.fish_type_id, ft.name;

-- Combined stock across ACTIVE shops (main dashboard requirement)
create or replace view public.v_stock_combined_active as
select
  fish_type_id,
  fish_name,
  round(sum(stock_kg)::numeric, 3) as combined_stock_kg
from public.v_stock_balance_shop
where shop_status = 'active'
group by fish_type_id, fish_name;

-- Sales totals (header level)
create or replace view public.v_sales_summary as
select
  sa.id as sale_id,
  sa.sale_date,
  sa.shop_id,
  sh.name as shop_name,
  sa.staff_id,
  st.full_name as staff_name,
  sa.customer_id,
  c.name as customer_name,
  sa.total_amount,
  sa.amount_paid,
  sa.amount_due,
  sa.payment_status,
  coalesce((select sum(si.qty_kg) from public.sale_items si where si.sale_id = sa.id),0) as total_kg,
  coalesce((select sum(si.cost_total) from public.sale_items si where si.sale_id = sa.id),0) as cost_of_fish_sold
from public.sales sa
join public.shops sh on sh.id = sa.shop_id
left join public.staff st on st.id = sa.staff_id
left join public.customers c on c.id = sa.customer_id;

-- Daily shop sales
create or replace view public.v_daily_shop_sales as
select sale_date, shop_id, shop_name,
  count(*) as sales_count,
  round(sum(total_amount)::numeric,2) as total_sales,
  round(sum(amount_paid)::numeric,2) as amount_received,
  round(sum(amount_due)::numeric,2) as amount_due,
  round(sum(total_kg)::numeric,3) as total_kg,
  round(sum(cost_of_fish_sold)::numeric,2) as cost_of_fish_sold
from public.v_sales_summary
group by sale_date, shop_id, shop_name;

-- Payment totals by day/shop/method (received cash/bank/etc.)
create or replace view public.v_daily_payments as
select
  p.payment_date,
  p.shop_id,
  sh.name as shop_name,
  p.method,
  round(sum(p.amount)::numeric,2) as total_received
from public.payments p
join public.shops sh on sh.id = p.shop_id
where p.method <> 'udhar'
group by p.payment_date, p.shop_id, sh.name, p.method;

-- Expenses by day/shop/category
create or replace view public.v_daily_expenses as
select
  e.expense_date,
  e.shop_id,
  sh.name as shop_name,
  e.category,
  round(sum(e.amount)::numeric,2) as total_expenses
from public.expenses e
join public.shops sh on sh.id = e.shop_id
group by e.expense_date, e.shop_id, sh.name, e.category;

-- Wastage cost by day/shop (from stock movements)
create or replace view public.v_daily_wastage as
select
  sm.movement_date as wastage_date,
  sm.shop_id,
  sh.name as shop_name,
  round(sum(sm.qty_kg)::numeric,3) as wastage_kg,
  round(sum(sm.qty_kg * sm.unit_cost)::numeric,2) as wastage_cost
from public.stock_movements sm
join public.shops sh on sh.id = sm.shop_id
where sm.movement_type = 'wastage'
group by sm.movement_date, sm.shop_id, sh.name;

-- Daily profit/loss per shop
-- Net Profit = Sales Revenue - Cost of Fish Sold - Expenses - Wastage Costs
create or replace view public.v_daily_profit_shop as
with sales as (
  select sale_date as d, shop_id, shop_name,
    sum(total_amount) as revenue,
    sum(cost_of_fish_sold) as cogs
  from public.v_sales_summary
  group by sale_date, shop_id, shop_name
),
exp as (
  select expense_date as d, shop_id, sum(amount) as expenses
  from public.expenses group by expense_date, shop_id
),
waste as (
  select movement_date as d, shop_id, sum(qty_kg * unit_cost) as wastage_cost
  from public.stock_movements where movement_type='wastage'
  group by movement_date, shop_id
),
all_keys as (
  select d, shop_id from sales
  union select d, shop_id from exp
  union select d, shop_id from waste
)
select
  k.d as report_date,
  k.shop_id,
  sh.name as shop_name,
  round(coalesce(s.revenue,0)::numeric,2) as sales_revenue,
  round(coalesce(s.cogs,0)::numeric,2) as cost_of_fish_sold,
  round(coalesce(e.expenses,0)::numeric,2) as expenses,
  round(coalesce(w.wastage_cost,0)::numeric,2) as wastage_cost,
  round((coalesce(s.revenue,0) - coalesce(s.cogs,0) - coalesce(e.expenses,0) - coalesce(w.wastage_cost,0))::numeric,2) as net_profit
from all_keys k
join public.shops sh on sh.id = k.shop_id
left join sales s on s.d=k.d and s.shop_id=k.shop_id
left join exp e on e.d=k.d and e.shop_id=k.shop_id
left join waste w on w.d=k.d and w.shop_id=k.shop_id;

-- Customer outstanding balances
create or replace view public.v_customer_balances as
select
  c.id as customer_id,
  c.name,
  c.phone,
  round(coalesce(sum(cd.original_due),0)::numeric,2) as total_credit,
  round(coalesce(sum(cd.amount_paid),0)::numeric,2) as total_paid,
  round(coalesce(sum(cd.balance_due),0)::numeric,2) as outstanding_balance
from public.customers c
left join public.customer_dues cd on cd.customer_id = c.id
group by c.id, c.name, c.phone;

-- Staff sales summary
create or replace view public.v_staff_sales as
select
  sa.sale_date,
  sa.shop_id,
  sh.name as shop_name,
  sa.staff_id,
  st.full_name as staff_name,
  count(*) as sales_count,
  round(sum(sa.total_kg)::numeric,3) as total_kg,
  round(sum(sa.total_amount)::numeric,2) as total_sales
from public.v_sales_summary sa
left join public.shops sh on sh.id = sa.shop_id
left join public.staff st on st.id = sa.staff_id
group by sa.sale_date, sa.shop_id, sh.name, sa.staff_id, st.full_name;

-- Helper: get weighted avg cost per kg for a fish at a shop (for COGS)
create or replace function public.get_avg_cost_per_kg(p_shop_id uuid, p_fish_type_id uuid)
returns numeric language sql stable as $$
  select coalesce(
    nullif(
      sum(case when movement_type in ('purchase','transfer_in','adjustment') then qty_kg * unit_cost else 0 end)
      / nullif(sum(case when movement_type in ('purchase','transfer_in','adjustment') then qty_kg else 0 end), 0),
    null),
    (select default_purchase_price from public.fish_types where id = p_fish_type_id),
    0
  );
$$;
