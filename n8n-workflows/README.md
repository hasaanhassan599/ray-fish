# n8n Workflows (Ray Fish App)

This folder contains **8 separate importable n8n workflow JSON files** for the Ray Fish system.

## Files
- `daily-profit-loss.json` (WF-01) - Daily Profit/Loss summary
- `shop-wise-sales.json` (WF-02) - Shop-wise sales report
- `combined-stock.json` (WF-03) - Combined fish stock report (active shops)
- `expense-report.json` (WF-04) - Expense summary by shop/category
- `staff-wise-sales.json` (WF-05) - Staff-wise sales report
- `customer-udhar.json` (WF-06) - Customer udhar (outstanding balances) report
- `whatsapp-daily-report.json` (WF-07) - Manual trigger WhatsApp daily report
- `daily-closing.json` (WF-08) - Scheduled daily closing + WhatsApp report

## How to import
1. Open n8n.
2. Click **Workflows** -> **Import from File**.
3. Import each JSON file one by one.
4. Open each workflow and set credentials/environment values (see below).
5. Test with **Execute workflow** before enabling schedule.

## Required credentials / environment variables (set in n8n)
> Never hardcode secrets in workflow JSON. Use n8n credentials or environment variables.

### Supabase (for reporting workflows)
- `SUPABASE_URL` = your Supabase project URL (example: `https://YOUR_PROJECT.supabase.co`)
- `SUPABASE_SERVICE_ROLE_KEY` = service role key (server-side only, keep secret)

Used by HTTP Request nodes calling Supabase REST/RPC endpoints:
- `GET /rest/v1/v_sales_by_shop?select=*`
- `GET /rest/v1/v_stock_combined_active?select=*`
- `GET /rest/v1/expenses?select=*,shops(name)`
- `GET /rest/v1/v_outstanding_udhar?select=*`
- `POST /rest/v1/rpc/calc_profit` (body includes `p_start`, `p_end`, optional `p_shop_id`)

### WhatsApp Business Cloud API (official Meta only)
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_REPORT_TO_NUMBER` (international format, e.g. `92XXXXXXXXXX`)

The WhatsApp node sends a POST request to:
`https://graph.facebook.com/v20.0/{{WHATSAPP_PHONE_NUMBER_ID}}/messages`

## Notes / assumptions
- These workflows are designed for **n8n** and the Supabase schema in `fish-business-app/supabase/migrations/`.
- They use simple HTTP Request + Code nodes so they are easy to edit.
- Profit calculation uses the SQL function `calc_profit` (migration 002). If you haven't run migrations, run them first.
- Timezone: set n8n instance timezone to **Asia/Karachi** for correct daily closing.
- WF-08 schedule is set to 20:00 daily (you can change it in the Schedule Trigger node).

## Quick test checklist
- WF-01 returns profit/loss JSON for today.
- WF-02 returns shop-wise sales rows.
- WF-03 returns combined active-shop stock.
- WF-06 returns customers with outstanding udhar.
- WF-07 sends a WhatsApp message (or shows successful API response in test mode).
- WF-08 runs on schedule and sends the daily closing report.
