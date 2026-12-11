# Backup & Restore (Simple)

## What to back up

### 1) Database (most important)
Your real business records live in Supabase Postgres (when connected).

**Supabase backups (recommended):**
- Use Supabase Dashboard backup/point-in-time features available on your plan.
- Also export important tables periodically (CSV) from Table Editor: `shops`, `fish_types`, `purchases`, `sales`, `sale_items`, `payments`, `expenses`, `stock_movements`, `customer_dues`, `staff`, `customers`.

**Manual SQL backup (if using your own Postgres):**
```bat
pg_dump -h HOST -U USER -d DBNAME -F c -f fish_backup.dump
```

### 2) App code/config
- Keep a copy of the project folder.
- Back up `.env.local` securely (contains keys). **Do not share it.**

### 3) n8n workflows
- The workflow JSON files are in `n8n-workflows/`.
- Also export workflows from n8n after you configure credentials.

## Demo mode data (browser local only)
- Demo mode stores data in browser localStorage (`fishbiz_demo_v1`).
- It can be lost if browser data is cleared.
- Use **Settings > Export Demo Data (JSON)** to save a copy.
- This is for testing only, not for real accounting records.

## Restore

### Restore Supabase/Postgres dump (self-hosted Postgres)
```bat
pg_restore -h HOST -U USER -d DBNAME -c fish_backup.dump
```

### Restore Supabase project
- Use Supabase dashboard restore/backup tools for your plan.
- For CSV exports, re-import into tables in the correct order (parents first): shops/fish_types/customers/staff -> purchases/sales -> sale_items/payments/stock_movements/customer_dues/expenses.

## Safety rules
- **Never run destructive SQL** (DROP/TRUNCATE/DELETE) on production without a confirmed backup.
- Test restores on a staging project first.
- Keep service-role keys and WhatsApp tokens secret.
