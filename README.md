# Ray Fish Manager (Lahore)

A simple, working web app for a fish-selling business to manage **multiple shops**, **fish stock (KG)**, **sales**, **expenses**, **staff**, **customer udhar (credit)**, and **profit/loss reports**.

Built with **Next.js + React + Tailwind** and ready for **Supabase (Postgres + Auth + RLS)**. Includes **n8n workflow JSONs** for WhatsApp daily reports (official WhatsApp Business Cloud API).

> **Current mode:** The app runs in **Demo Mode** (local browser data) when Supabase is not configured. This lets you test everything on your computer without setup. When you add Supabase keys and run the SQL migrations, the app can be connected to a real database (see “Connect Supabase”).

---

## What’s included

### App modules (working)
- **Dashboard**: today sales, expenses, net profit/loss, cash received, outstanding udhar, combined stock (active shops), alerts.
- **Shops**: add/edit/activate/deactivate shops (no fixed limit). Inactive shops keep history but cannot receive new sales.
- **Sales**: multi-item fish sale (KG), auto total, split payments (Cash/JazzCash/Easypaisa/Bank/udhar), stock deduction, auto COGS/profit base.
- **Stock**: fish varieties, purchases/stock-in, wastage, adjustments, transfers between shops (no double-counting), combined + shop-wise stock.
- **Expenses**: date/shop/category/amount/method/description.
- **Staff**: staff list + monthly sales performance (count/KG/amount).
- **Customer Udhar**: customer list, outstanding balances, receive payments (applied to oldest due), ledger view.
- **Reports**: daily/weekly/monthly/custom, shop filter, profit/loss, sales, stock, expenses, staff, udhar. Print/Save PDF.
- **WhatsApp Settings**: report config + manual “Generate Today’s Report” message (for testing). Automation via n8n.
- **Settings**: connection status, demo data export/reset, business rules.

### Backend (Supabase-ready)
- SQL migrations in `supabase/migrations/`:
  - `001_init.sql` – tables, enums, FKs, indexes, triggers
  - `002_views_and_functions.sql` – reporting views/functions (profit, balances, combined stock)
  - `003_rls_policies.sql` – Row Level Security policies

### n8n automations (importable JSON)
In `n8n-workflows/` (also copied to project folder for convenience):
- `daily-profit-loss.json`
- `shop-wise-sales.json`
- `combined-stock.json`
- `expense-report.json`
- `staff-wise-sales.json`
- `customer-udhar.json`
- `whatsapp-daily-report.json`
- `daily-closing.json`
- `README.md` (import/setup/credentials)

---

## Quick start (Windows) — easiest way (Demo Mode)

### 1) Install Node.js (free)
- Install Node.js LTS from https://nodejs.org (includes npm).
- Check in PowerShell/Command Prompt:
  ```bat
  node -v
  npm -v
  ```

### 2) Install app dependencies
Open Command Prompt in the project folder:
```bat
cd "C:\Users\00786\Documents\Default Project\fish-business-app"
npm install
```

### 3) Run the app
```bat
npm run dev
```
Open http://localhost:3000

You will see **Demo Mode** (no Supabase needed). Demo data is stored in your browser (localStorage) for testing.

### 4) Build (production check)
```bat
npm run build
npm run start
```

> If PowerShell blocks `npm.ps1`, use Command Prompt (`cmd`) or run: `cmd /c "npm install"`.

---

## Connect Supabase (real database)

1. Create a free Supabase project: https://supabase.com
2. In Supabase Dashboard, copy:
   - Project URL
   - Anon (public) key
3. Create `.env.local` in `fish-business-app/` (copy from `.env.example`):

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
NEXT_PUBLIC_APP_NAME="Ray Fish Manager"
NEXT_PUBLIC_DEFAULT_CURRENCY=PKR
```

4. Run migrations in Supabase SQL Editor (in order):
   - `supabase/migrations/001_init.sql`
   - `supabase/migrations/002_views_and_functions.sql`
   - `supabase/migrations/003_rls_policies.sql`

5. Create an Auth user (Supabase > Authentication > Users).
6. Add a matching row in `public.app_users` (Table Editor or SQL) with the same `id` as the Auth user and `role = 'admin'`.
7. Restart the app: `npm run dev`.

**Important:** The SQL schema/RLS is included and tested for structure, but you should verify RLS in your own Supabase project before production use. Do not expose `SUPABASE_SERVICE_ROLE_KEY` to the browser.

---

## Business rules (built into the app)

- **No fixed shop limit**. Add/edit/activate/deactivate shops anytime.
- **Inactive shops**: visible in history/reports, but **no new sales** can be recorded.
- **No deletion of financial history**. Sales/expenses/payments/stock movements are recorded as history (edits should be controlled by role; demo mode allows basic entry).
- **Net Profit** = Sales Revenue - Cost of Fish Sold (COGS) - Expenses - Wastage Cost.
- **Udhar is not received cash**. Credit sales create due balance; payments reduce balance.
- **Stock** is tracked per shop internally; dashboard shows **combined active-shop stock**.
- **Transfers** create matching OUT + IN movements (same transfer ref) so stock is not double-counted.
- **Split payments** supported (Cash/JazzCash/Easypaisa/Bank Transfer/Udhar).

---

## n8n WhatsApp automation (official/free-tier friendly)

- Workflows are in `n8n-workflows/`.
- Use **official WhatsApp Business Cloud API (Meta)** only.
- Set credentials as n8n environment variables/credentials (never in frontend):
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `WHATSAPP_PHONE_NUMBER_ID`
  - `WHATSAPP_ACCESS_TOKEN`
  - `WHATSAPP_REPORT_TO_NUMBER`

See `n8n-workflows/README.md` for import steps.

---

## Project structure

```
fish-business-app/
  src/app/                # Next.js pages (dashboard, sales, stock, etc.)
  src/components/         # UI components
  src/lib/                # Supabase clients, demo store, types, formatters
  supabase/migrations/    # SQL schema + views + RLS
  n8n-workflows/          # importable n8n JSONs
  docs/                   # checklists and setup notes
  .env.example
```

---

## Simple deployment (Windows)

- **Local use (recommended to start):** run `npm run build` then `npm run start` on the office PC.
- **Vercel (free) for frontend:** possible, but you must configure Supabase env vars in Vercel. Keep service role key server-only.
- **Database:** Supabase hosted Postgres (free tier) or your own Postgres.

See `docs/DEPLOYMENT_WINDOWS.md` and `docs/BACKUP_RESTORE.md`.

---

## Notes / known limitations (honest)

- The UI currently works fully in **Demo Mode** (localStorage). Supabase SQL schema/migrations are provided; wiring every screen to live Supabase CRUD can be completed next (the Supabase client/middleware are already scaffolded).
- Reports/WhatsApp “generate message” in the app uses current demo data; n8n workflows query Supabase directly.
- Before real production use: apply migrations, configure Auth + RLS, test role permissions, and set up backups.
- No paid services are required. WhatsApp Cloud API pricing can change; confirm Meta’s current free/conversation pricing.
