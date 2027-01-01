# API Documentation

Base URL: `/api/v1`

## Authentication

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `POST /auth/forgot-password`
- `POST /auth/reset-password`

Protected requests use `Authorization: Bearer <access-token>`.

## Core APIs

- `GET /companies`
- `GET /companies/:symbol`
- `POST /screeners/run`
- `POST /scoring/opportunity`
- `POST /governance/assess`
- `POST /valuation/dcf`
- `POST /valuation/sensitivity`
- `POST /valuation/scenarios`
- `GET /portfolio`
- `POST /portfolio/holdings`
- `PATCH /portfolio/holdings/:id`
- `DELETE /portfolio/holdings/:id`
- `GET /watchlists`
- `POST /watchlists`
- `POST /watchlists/:id/stocks`
- `DELETE /watchlists/:id/stocks/:stockId`
- `GET /theses`
- `POST /theses`
- `PUT /theses/:id`
- `DELETE /theses/:id`
- `GET /data/status`
- `POST /data/refresh`
- `POST /data/import/csv`
- `POST /ai/research`

All data and AI responses must indicate demo provenance until live providers are configured.

`GET /companies/:symbol` includes `dataConfidence` for ROCE, revenue CAGR, CFO/PAT, promoter pledging, and order book. Current data is exclusively demo or unavailable, so every metric is low confidence; missing values are null and are not treated as verified zeroes. This is not a general provider-data confidence engine.

`POST /scoring/opportunity` reports `confidencePercent` as weighted category coverage only. It does not assess source verification or freshness.

`POST /auth/forgot-password` returns `503 PASSWORD_RESET_DELIVERY_UNAVAILABLE` until an email delivery provider is configured. `POST /data/refresh` returns `503 DATA_PROVIDER_NOT_CONFIGURED` until a live data provider is configured; it does not queue a refresh.

`POST /governance/assess` accepts user-entered evidence records with a metric, numeric value, source, ISO date, and reporting period; it returns rule-based flags, evidence coverage, and missing metrics. Flag `classification` is `UNVERIFIED_EVIDENCE` (replacing the misleading `CONFIRMED_FACT` value); interpretations are separately identified as forward-looking judgments. The API does not authenticate source documents.

Thesis endpoints require authentication and are scoped to the current user. Create and replace require nonempty `symbol`, `thesis`, `undervalued`, `growthDrivers`, `competitiveAdvantages`, `holdingPeriod`, `valuationAssumptions`, `majorRisks`, and `invalidationConditions`. `meta.demo` indicates in-memory storage, which is lost on API restart; PostgreSQL storage requires the thesis migration. Automated contradiction alerts are not implemented.

Portfolio holdings include `currentPrice` and `priceSource` (`demo` or `unavailable`). A missing quote has a null price, and total `marketValue` and `unrealizedPnL` are null if any holding lacks a quote. `meta.demo` describes demo persistence, not quote provenance; all currently available quotes are demo fixtures, including for persisted portfolios.
