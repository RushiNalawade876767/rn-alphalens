# Database Schema

Prisma is configured for PostgreSQL. The baseline migration defines users, sessions, refresh tokens, password resets, audit logs, companies, stocks, financial statements, prices, announcements, portfolios, watchlists, journals, and preferences.

Run locally:

```powershell
docker compose up -d postgres redis
copy .env.example .env
npm run db:generate
npm run db:migrate
npm run db:seed
```

PostgreSQL execution requires Docker Desktop or a managed PostgreSQL instance. It was not available in the current workspace, so migration execution remains to be verified against a running server.
