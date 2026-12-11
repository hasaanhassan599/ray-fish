# Windows Deployment (Simple)

This guide is for running the Ray Fish app on a Windows PC in a shop/office.

## Option A — Local PC (recommended for start)

### Prerequisites
- Windows 10/11
- Node.js LTS installed (https://nodejs.org)

### Steps
1. Copy the project folder to the PC, e.g. `C:\FishBusiness\fish-business-app`
2. Open Command Prompt:
   ```bat
   cd C:\FishBusiness\fish-business-app
   npm install
   ```
3. Create `.env.local` from `.env.example` and fill Supabase values (or leave blank for Demo Mode).
4. Build and start:
   ```bat
   npm run build
   npm run start
   ```
5. Open the app at: http://localhost:3000

### Auto-start tip (simple)
- Create a `.bat` file named `start-fish-app.bat`:
  ```bat
  cd /d C:\FishBusiness\fish-business-app
  npm run start
  ```
- Run it after Windows starts. (For true auto-start, use Task Scheduler.)

## Option B — Vercel (free) + Supabase
- Good for access from multiple devices.
- Steps:
  1. Push code to a private GitHub repo.
  2. Import into Vercel.
  3. Add env vars in Vercel project settings (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
  4. **Do NOT add service role key as a public env var**. Only use service role key in secure server-side environments if needed.
  5. Deploy.

## Important production checks
- Run Supabase migrations in order.
- Create admin user in `app_users`.
- Test RLS policies (owner/admin/staff) with real users.
- Enable Supabase backups (see BACKUP_RESTORE.md).
- Use HTTPS when deployed publicly.
- Do not use Demo Mode for real business records (demo data is browser-local).
