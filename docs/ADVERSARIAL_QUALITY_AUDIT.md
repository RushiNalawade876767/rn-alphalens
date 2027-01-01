# Adversarial quality audit

## Scope and method

Tested financial calculations, validation, authentication, CSV import, portfolio and watchlist behavior using focused automated tests. PostgreSQL concurrency tests ran against a temporary isolated PostgreSQL 17 instance; both migrations were applied and the instance was stopped and removed. The existing shared database was not changed. This is not a comprehensive security review.

## Confirmed bugs

| Severity | Reproduction / impact | Resolution |
|---|---|---|
| High | Six concurrent refreshes of one PostgreSQL token produced multiple successful rotations; a token could be used more than once. | Fixed with a conditional token claim and replacement in one transaction. A losing request no longer clears a potentially newer cookie. Regression: `postgres.integration.test.ts`, concurrent refresh. |
| High | An expired PostgreSQL session still permitted refresh when its token had not expired. | Fixed: both session and token expiration are enforced and replacement expiration is capped at session expiration. Regression: expired-session test. |
| High | Eight simultaneous initial portfolio requests created up to eight portfolios for one user. Later requests could read a different portfolio and make holdings appear missing. | Fixed default-portfolio creation with a per-user database row lock shared by portfolio and CSV paths. Regression: concurrent default-portfolio test. Existing duplicate portfolios are not merged or deleted. |
| High | A negative debt-to-equity value passed hidden-gem leverage screening, and negative profit divided by negative equity or capital produced a positive ROE/ROCE. | Fixed: negative leverage is rejected by this screen; ROE/ROCE require positive denominators. Regression: financial-engine edge cases. |
| Medium | Concurrent first watchlist reads created multiple default lists. | Fixed with the same per-user database locking approach. Regression: concurrent default-watchlist test. Existing duplicates are not merged. |
| Medium | Concurrent additions of the same symbol to a PostgreSQL watchlist returned 503 for duplicate requests rather than the intended conflict response. | Fixed unique-constraint error mapping to 409. Regression: concurrent watchlist additions. |
| Medium | Concurrent registration using the same email produced two successes in demo mode and could return 500 in PostgreSQL mode. | Fixed the in-memory race and database uniqueness handling; database user/session/audit creation is transactional. Regressions cover both modes. |
| Medium | A CSV with normalized duplicate headers, such as `quantity` and `Quantity`, silently selected one value and imported it. | Fixed: ambiguous headers are rejected before writes. Regression verifies the portfolio remains unchanged. |
| Medium | A score with missing weighted categories received an ordinary risk classification despite incomplete evidence. | Fixed: classification is `Insufficient Data` until all positively weighted categories are supplied; score and coverage remain visible. Regression covers partial and empty input. |
| Medium | Invalid whitespace symbols and values too large for database decimal columns were accepted for holdings; repeated demo upserts also changed the holding ID. | Fixed symbol normalization/validation, conservative database-compatible numeric bounds and stable demo IDs on upsert. Regression covers invalid input and repeat saves. |
| Medium | Large finite financial inputs could overflow into non-finite ratios or working-capital values. | Fixed affected return ratios, PEG, percentages, receivables growth and net working capital to return unavailable rather than a non-finite value. Regression uses extreme values. |
| Low | A partial governance-threshold override was rejected because the enum record required every key. | Fixed with partial-record validation. Regression verifies a one-field override. |
| Low | Malformed JSON was handled as a 500 rather than a client error. | Fixed explicit 400 handling; oversized JSON returns 413. Regression checks malformed JSON. |
| Medium | A database failure during registration/login surfaced as a generic 500, and failure after partial registration could leave inconsistent records. | Fixed explicit 503 responses and transactionally grouped database registration/session/audit writes. Regression checks unreachable database behavior. |

## Tests and boundaries

- Invalid and expired access tokens are rejected in API tests. Refresh replay, concurrent reuse and expired database sessions are tested separately.
- Missing cash flow and margin cannot qualify demo hidden gems; unavailable quotes remain unavailable rather than substituting purchase cost. Missing positively weighted scoring categories now suppress classification.
- Malformed and duplicate-column CSV input is rejected without changing the existing holdings. Duplicate watchlist writes are covered against PostgreSQL.
- Incomplete financial-period ingestion, financial-statement comparison and live-feed failures cannot be exercised end-to-end: there is no configured live provider or normalized financial-period pipeline.
- Existing Playwright tests exercise selected dashboard, screener, governance, thesis, watchlist, portfolio, authentication and failure states using mocked responses where applicable. They are not exhaustive accessibility or real-provider tests.

## Remaining risks

- Logout currently revokes the presented refresh token, not all access tokens already issued; an access token may remain usable until expiry. Full session revocation and concurrent logout/refresh behavior require further work.
- Existing duplicate portfolios/watchlists are not automatically reconciled, because merging or deleting user data requires an explicit migration strategy.
- Database concurrency tests cover selected routes and do not prove all transactions, failure timing, backup/restore or connection-pool behavior.
- No transaction-ledger workflow is implemented; repeated holding upserts replace the position rather than representing trades. Idempotency of real trade transactions is therefore not verified.
- Governance and financial evidence are user-entered or demo data, not independently verified. Source freshness, complete comparable periods, live data ingestion and automated thesis alerts remain unfinished.
