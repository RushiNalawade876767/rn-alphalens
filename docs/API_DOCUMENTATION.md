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
- `GET /data/status`
- `POST /data/refresh`
- `POST /data/import/csv`
- `POST /ai/research`

All data and AI responses must indicate demo provenance until live providers are configured.

`POST /auth/forgot-password` returns `503 PASSWORD_RESET_DELIVERY_UNAVAILABLE` until an email delivery provider is configured. `POST /data/refresh` returns `503 DATA_PROVIDER_NOT_CONFIGURED` until a live data provider is configured; it does not queue a refresh.

`POST /governance/assess` accepts user-entered evidence records with a metric, numeric value, source, ISO date, and reporting period; it returns rule-based flags, evidence coverage, and missing metrics. The API validates the evidence shape and separates reported facts from forward-looking judgments, but does not authenticate source documents. Results must be treated as user-submitted and unverified.

Portfolio holdings include `currentPrice` and `priceSource` (`demo` or `unavailable`). A missing quote has a null price, and total `marketValue` and `unrealizedPnL` are null if any holding lacks a quote. `meta.demo` describes demo persistence, not quote provenance; all currently available quotes are demo fixtures, including for persisted portfolios.
