# Known Limitations

- Demo financial and market records are not live and must not be used for investment decisions.
- Portfolio prices use demo fixtures when available; missing quotes and portfolio totals requiring them are unavailable, not estimated from purchase cost.
- Authentication uses Prisma when `DATABASE_URL` is configured and falls back to in-memory storage only in non-production development/tests; production now refuses to start without PostgreSQL connectivity and a strong JWT secret. The Prisma path has not yet been runtime-verified against PostgreSQL.
- Prisma persistence is provisioned but has not yet been connected to a running PostgreSQL server in this workspace.
- Live NSE/BSE, licensed market, filing, and shareholding providers are not configured. Governance review accepts user-entered source-linked evidence, but does not independently verify sources or ingest filings.
- Password-reset email delivery is not configured; forgot-password requests return an explicit unavailable error without disclosing whether an account exists.
- Data refresh is not queued until a live provider is configured; the API returns an explicit unavailable error.
- The AI endpoint does not execute an LLM provider until credentials are configured.
- Seventeen Playwright flows cover the core UI and mocked database/AI failure recovery, including stale portfolio responses, watchlist actions, portfolio prefill, and data-source status. Database-backed and live-provider integration tests remain outstanding.
- Dashboard index values and governance alert outcomes are unavailable until providers are configured; the market breadth chart and company facts remain explicitly labelled illustrative/demo fixtures.
- Dashboard, discovery, screener, research, and watchlist company data now flow through typed API responses; the API currently serves labelled demo fixtures.
- `npm audit --omit=dev --workspace=apps/api` reports four high-severity advisories in Prisma 6.19.3's transitive `deepmerge-ts`/`effect` dependencies. The reported fix requires a major Prisma upgrade, so it was not applied without compatibility testing.
