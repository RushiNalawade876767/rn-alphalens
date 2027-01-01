# Known Limitations

- Demo financial and market records are not live and must not be used for investment decisions.
- Portfolio prices use demo fixtures when available; missing quotes and portfolio totals requiring them are unavailable, not estimated from purchase cost.
- Authentication uses Prisma when `DATABASE_URL` is configured and falls back to in-memory storage only in non-production development/tests; production refuses to start without PostgreSQL connectivity and a strong JWT secret. Registration and authenticated ownership passed a limited isolated PostgreSQL test; the full session lifecycle remains unverified there.
- Both Prisma migrations and selected portfolio/thesis persistence and isolation checks passed against a temporary PostgreSQL 17 instance. No persistent project-specific database or connection is configured; other DB flows and restore remain unverified.
- Live NSE/BSE, licensed market, filing, and shareholding providers are not configured. Governance review accepts user-entered source-linked evidence, but does not independently verify sources or ingest filings.
- Research shows a separate, low-confidence indicator for demo and unavailable financial metrics. Source-aware freshness checks and provider-backed confidence scoring are not implemented; opportunity-score confidence is category coverage, not source verification.
- User-owned thesis create/edit/delete works in demo memory or configured PostgreSQL. Automatic contradiction alerts and early-signal detection are not implemented and require reliable time-series and announcement sources.
- Password-reset email delivery is not configured; forgot-password requests return an explicit unavailable error without disclosing whether an account exists.
- Data refresh is not queued until a live provider is configured; the API returns an explicit unavailable error.
- The AI endpoint does not execute an LLM provider until credentials are configured.
- Twenty-one Playwright flows cover the core UI and mocked database/AI failure recovery, including thesis and screener behavior. Only selected database-backed paths have integration coverage; live-provider integration tests remain outstanding.
- Dashboard index values and governance alert outcomes are unavailable until providers are configured; the market breadth chart and company facts remain explicitly labelled illustrative/demo fixtures.
- Dashboard, discovery, screener, research, and watchlist company data now flow through typed API responses; the API currently serves labelled demo fixtures.
- Full `npm audit` reported zero known vulnerabilities after dependency updates. Prisma 6's scoped deepmerge-ts 8 override is outside its pinned major range; tested configuration and selected database paths passed, but complete compatibility and security are not established.
