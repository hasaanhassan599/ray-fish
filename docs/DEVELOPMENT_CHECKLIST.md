# Development Checklist - Ray Fish Management System

## Environment (inspected)
- [x] Node.js: v24.22.1
- [x] npm: 11.19.1 (works via cmd; PowerShell script policy blocks npm.ps1)
- [x] Git: 2.56.1.windows.1
- [ ] OpenCode CLI on PATH: not found (agent is running in OpenCode harness)
- [x] Existing project files: workspace was empty; project initialized

## Phase 1 - Environment & Project Init
- [x] Inspect environment
- [x] Initialize Next.js app (`fish-business-app`)
- [x] Add Supabase + UI dependencies to package.json
- [x] Create .env.example
- [~] Install npm dependencies (running; Windows/npm script-policy issue worked around with --ignore-scripts)

## Phase 2 - Database (Supabase/Postgres)
- [ ] SQL migration: tables, enums, constraints, indexes
- [ ] SQL migration: views/functions for dashboard & reports
- [ ] SQL migration: RLS policies
- [ ] Seed/sample data (for testing only)

## Phase 3 - Auth & Dashboard UI
- [ ] Supabase client (browser/server/middleware)
- [ ] Login/auth flow
- [ ] App layout + sidebar navigation
- [ ] Dashboard cards + filters

## Phase 4 - Shop Management
- [ ] CRUD + activate/deactivate
- [ ] Shop filters used across system

## Phase 5 - Sales & Payments
- [ ] Multi-item sale entry
- [ ] Split payments (cash/jazzcash/easypaisa/bank/udhar)
- [ ] Auto totals / due calculation

## Phase 6 - Stock Management
- [ ] Fish types, purchases, stock movements
- [ ] Sale deduction, wastage, adjustments, transfers
- [ ] Combined stock dashboard + shop-wise internal stock

## Phase 7 - Expenses & Staff
- [ ] Expense module + reports
- [ ] Staff module + assignment + performance

## Phase 8 - Customer Udhar
- [ ] Customer ledger, credit sales, partial/full payments
- [ ] Outstanding balance auto-update

## Phase 9 - Reports
- [ ] Daily/weekly/monthly, shop/staff/fish filters
- [ ] Profit/loss (actual cost, wastage, expenses)
- [ ] Printable/export-friendly views

## Phase 10 - n8n Workflows (JSON)
- [ ] daily-profit-loss.json
- [ ] shop-wise-sales.json
- [ ] combined-stock.json
- [ ] expense-report.json
- [ ] staff-wise-sales.json
- [ ] customer-udhar.json
- [ ] whatsapp-daily-report.json
- [ ] daily-closing.json

## Phase 11 - WhatsApp Cloud API
- [ ] n8n workflow config docs (official Cloud API, no hardcoded secrets)

## Phase 12 - Testing
- [ ] Build/lint/test
- [ ] Fix errors

## Phase 13 - Windows deployment & backup docs
- [ ] README + FREE_TOOLS_SETUP + WINDOWS_DEPLOYMENT
