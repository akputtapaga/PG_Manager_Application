# 6. Optional integrations

The app works fully without these. Add them per client in `/srv/pg-clients/<name>/.env`. Always use the **client's own** accounts so their data stays theirs.

WhatsApp needs no setup: every reminder, receipt and link opens WhatsApp with the message typed in, and the owner taps Send. It's free, needs no Meta account, and reaches every tenant.

## 6.1 Supabase Storage (only for the Vercel route)

On a VPS, ID photos and complaint photos are stored in the client's folder (`.data/uploads`) and included in backups. On Vercel there's no permanent disk, so use Supabase Storage:
1. Supabase → Storage → New bucket → name it per client (e.g. `pg-saicomfort`), keep it **private**.
2. Project Settings → API → copy the Project URL and the **service_role** key (never share it).
3. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET=pg-saicomfort`.
