# Next Steps

1. Provide an authorized, dedicated PostgreSQL database and set its `DATABASE_URL` in the ignored root `.env`. A PostgreSQL 17 Windows service is running locally, but its ownership, access credentials, and suitability for this project have not been verified; do not modify an existing shared database. Managed PostgreSQL or Docker Compose is an alternative. On the latest check C: had only 0.16 GB free; resolve storage capacity before database provisioning.
2. Run Prisma generation/migrations and verify remaining auth, portfolio, watchlist, health, backup and restore behavior against that database. Both migrations and selected portfolio/thesis isolation checks passed on temporary PostgreSQL.
3. Configure a licensed market/financial provider using local credentials; do not commit or paste secrets. No provider is currently configured, so live data ingestion cannot be completed yet.
4. Persist provider financial statements with reporting basis, source, retrieval/version and quality metadata.
5. Add source-document verification and provider ingestion to the governance evidence worksheet; it currently screens user-entered evidence and clearly marks it unverified.
6. Add ingestion scheduling, provider health, retries, and stale-data visibility.
7. Connect generated AI research to persisted verified sources and retain citations after configuring an approved LLM provider.
8. Add database-backed and live-provider integration coverage when those services are configured. Playwright now covers mocked database and AI failure recovery, alongside core UI flows.
9. Monitor advisories and replace the Prisma 6 deepmerge-ts major override with an upstream-supported update; the current full `npm audit` reported no known vulnerabilities and selected Prisma checks passed.
10. Complete security audit, production secret configuration, and dependency review.
