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

Current verified baseline: 13 financial-engine tests, 22 API tests, and 17 Playwright tests. These checks do not prove PostgreSQL migration behavior, live provider ingestion, email delivery, or AI provider integration. Add service-backed integration checks when those dependencies are provisioned.
