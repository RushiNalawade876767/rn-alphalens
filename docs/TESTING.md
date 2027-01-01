# Testing

Run the project checks from the repository root:

```powershell
npm run typecheck
npm test
npm run test:e2e
npm run build
```

- `npm test` runs the financial-engine unit tests and API tests.
- `npm run test:e2e` runs Playwright browser workflows; current tests mock external/API responses where appropriate.
- `npm run build` builds the financial engine, API, and web application.

Current verified baseline: 13 financial-engine tests, 25 API tests, and 21 Playwright tests. One additional PostgreSQL integration test passed separately against a temporary isolated database; it is skipped in the normal run. These checks do not prove all PostgreSQL behaviors, live provider ingestion, email delivery, or AI integration.

To run the PostgreSQL test, provision a disposable dedicated database named `alphalens_test` or beginning `alphalens_test_`, apply migrations using its `DATABASE_URL`, and set the same connection in `TEST_DATABASE_URL` before running `npx vitest run src/postgres.integration.test.ts` from `apps/api`. The test writes accounts and data and does not clean them up; never point it at a shared or production database.
