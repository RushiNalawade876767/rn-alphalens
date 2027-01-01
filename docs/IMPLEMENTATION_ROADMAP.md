# Implementation Roadmap

## Completed foundation

- Greenfield monorepo, typed API, financial engine, and labelled demo data.
- Portfolio and watchlist UI/API flows, CSV import, DCF, screener, and evidence-based governance screening.
- Authentication baseline, Prisma schemas/repositories, API and frontend tests, and CI build/test workflow.
- Data-source status UI and explicit unavailable states for unconfigured live market data.

## Remaining work (external services and production scope)

1. Provision PostgreSQL and run Prisma migrations; verify persistent auth, portfolio, and watchlist flows.
2. Select and contract licensed market, financial-statement, filing, and corporate-action providers; implement adapters, provenance, freshness, and scheduled ingestion.
3. Configure and verify provider-backed AI, email/password-reset delivery, and document extraction with citations.
4. Complete missing research product areas and production-grade security controls, including email verification, CSRF review, operational audit/retention, and authorization review.
5. Add integration tests against configured PostgreSQL and provider sandboxes; complete production hosting, secret management, observability, backup/restore, and deployment validation.
6. Resolve Prisma transitive dependency advisories through a tested ORM upgrade and migration verification.
7. Expand financial-data confidence to evaluate verified source provenance, reporting periods, freshness, and completeness without equating score coverage with data reliability.
8. Implement early-signal screening using comparable, source-linked historical disclosures; label missing evidence and avoid implying the market has not recognized a change.
9. Implement user-owned investment theses with durable storage and monitoring for possible contradictions in sourced results and announcements; distinguish alerts from confirmed invalidations.
