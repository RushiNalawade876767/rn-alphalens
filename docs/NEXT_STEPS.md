# Next Steps

1. Finish moving Docker Desktop's disk image to D:, then run `docker compose up -d postgres`. The Docker CLI could not reach the engine in the latest check; Docker data remained on C: with 0.24 GB free. The selected `D:\DockerDesktopData` location did not persist, while D: has 326 GB free. An authorized managed PostgreSQL `DATABASE_URL` is an alternative.
2. Run Prisma generation/migrations and verify auth, portfolio, watchlist, and health behavior against that database.
3. Configure a licensed market/financial provider using local credentials; do not commit or paste secrets. No provider is currently configured, so live data ingestion cannot be completed yet.
4. Persist provider financial statements with reporting basis, source, retrieval/version and quality metadata.
5. Add source-document verification and provider ingestion to the governance evidence worksheet; it currently screens user-entered evidence and clearly marks it unverified.
6. Add ingestion scheduling, provider health, retries, and stale-data visibility.
7. Connect generated AI research to persisted verified sources and retain citations after configuring an approved LLM provider.
8. Add database-backed and live-provider integration coverage when those services are configured. Playwright now covers mocked database and AI failure recovery, alongside core UI flows.
9. Review the four high-severity Prisma-transitive dependency advisories and plan a compatible major Prisma upgrade; do not use `npm audit fix --force` without migration/testing.
10. Complete security audit, production secret configuration, and dependency review.
