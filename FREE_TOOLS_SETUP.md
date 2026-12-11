# Free Tools Setup (No Paid Services)

This project is designed to run on free/open-source tools.

## 1) Node.js + npm (free)
- Download: https://nodejs.org (LTS)
- Used for: running the Next.js app locally
- Cost: Free

## 2) VS Code (free, optional)
- Download: https://code.visualstudio.com
- Used for: editing code/config
- Cost: Free

## 3) Supabase (free tier) — database + auth
- Website: https://supabase.com
- Used for: Postgres database, Auth (login), Row Level Security
- Cost: Free tier available (check current limits in Supabase dashboard)
- Setup:
  1. Create project
  2. Copy Project URL + anon key to `.env.local`
  3. Run SQL migrations from `supabase/migrations/` in SQL Editor
  4. Create auth user and `app_users` row

## 4) n8n (free self-hosted)
- Website: https://n8n.io
- Used for: scheduled reports / WhatsApp automation workflows
- Cost: Free if self-hosted (Community Edition). n8n cloud has paid plans.
- Windows self-host option (simple): use n8n Desktop or Docker (Docker Desktop may require license for some business use; check Docker terms). Alternatively run via Node/npm if supported by your setup.
- Import the JSON files from `n8n-workflows/`.

## 5) WhatsApp Business Cloud API (official Meta)
- Website: https://developers.facebook.com/docs/whatsapp/cloud-api
- Used for: sending daily report messages
- Cost: Meta pricing can change; there may be free conversation allowances depending on Meta policy. **Confirm current pricing before enabling.**
- Important:
  - Use only the official Cloud API.
  - Keep access token in n8n credentials/env vars (never in frontend).

## 6) Git (free, optional)
- Download: https://git-scm.com
- Used for: version control/backups

## What NOT to use
- No paid SMS/WhatsApp unofficial gateways
- No paid hosting required (can run locally on Windows PC)
- No paid database required (Supabase free tier or local Postgres)

## Recommended local-only setup (zero monthly cost)
- Run Next.js app on the office Windows PC (`npm run dev` or `npm run start`)
- Use Supabase free tier for DB/Auth (or local Postgres if you prefer)
- Run n8n locally only when you need automations
- Use WhatsApp manual report copy button if you don't want API setup yet
