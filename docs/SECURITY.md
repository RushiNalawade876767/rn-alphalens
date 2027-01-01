# Security notes

This is a development baseline, not a production security certification. Do not deploy with demo credentials or data.

## Current controls

- Helmet security headers, disabled `X-Powered-By`, a JSON request-size limit, and credentialed CORS restricted to `WEB_ORIGIN`.
- Authentication endpoints have a rate limit of 30 requests per 15 minutes.
- Access JWTs are short-lived and kept in web-app memory; refresh tokens are HTTP-only cookies, rotated on refresh, and stored hashed when PostgreSQL is used.
- Production startup requires PostgreSQL connectivity and a non-placeholder JWT secret of at least 32 characters.
- Password-reset delivery and live-data refresh return explicit unavailable errors when their integrations are not configured.
- Provider keys and database credentials belong in an untracked local `.env` or a production secret manager; never in source control or browser code.

## Before production

- Configure HTTPS, production CORS origins, database least-privilege credentials, managed secrets, backups, and monitoring.
- Review cookie, CSRF, and cross-origin behavior against the final deployment topology; the current refresh cookie uses `SameSite=Lax`.
- Complete email verification and password-reset delivery, authorization review, audit-log retention, and abuse/rate-limit testing.
- Run dependency scanning and remediate the known Prisma transitive advisories only through a compatible, tested upgrade.
- Test restore procedures and verify that logs and analytics do not expose credentials, access tokens, or unnecessary personal data.

The in-memory repositories are for non-production development/tests only. Live PostgreSQL migration behavior has not been runtime-verified in this workspace.
