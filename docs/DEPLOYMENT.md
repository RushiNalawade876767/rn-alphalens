# Deployment and local services

## Local development

1. Install a supported Node.js version (22.12 or later in the 22.x line, 24.x, or 26+) and npm dependencies with `npm install`.
2. Copy `.env.example` to `.env`; replace the example JWT secret with a random value.
3. Start local PostgreSQL and Redis with `docker compose up -d postgres redis`.
4. Generate the Prisma client and apply migrations: `npm run db:generate` then `npm run db:deploy`.
5. Start the API and web app in separate terminals using `npm run dev:api` and `npm run dev:web`.

The Compose PostgreSQL username/password are intentionally development-only. Do not reuse them outside a local environment.

## Production prerequisites

- Set `NODE_ENV=production`, a reachable PostgreSQL `DATABASE_URL`, a unique JWT secret of at least 32 characters, and the intended `WEB_ORIGIN`.
- Provision TLS at the hosting edge and store all credentials in the platform's secret manager.
- Build with `npm run build`; apply reviewed database migrations with `npm run db:deploy` as a release step.
- Configure health checks against `/api/v1/health`, logging/monitoring, backups, and restore validation.
- Do not enable live-data claims until licensed providers are configured and their source, freshness, and failure handling have been verified.

No hosted deployment target or managed database is configured or verified by this repository yet. The local Compose manifest is not a production deployment configuration.
