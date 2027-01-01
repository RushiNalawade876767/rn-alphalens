# Architecture

RN AlphaLens uses a modular monorepo:

- `apps/web`: React, TypeScript, Vite institutional research terminal.
- `apps/api`: Express REST API, authentication, screening, valuation, and provider boundaries.
- `packages/financial-engine`: Pure, testable financial formulas.
- `apps/api/prisma`: PostgreSQL schema, migrations, and demo seed.

The API exposes versioned endpoints under `/api/v1`. External market, financial, announcement, news, shareholding, and LLM providers must implement adapter interfaces and must never be silently replaced with fabricated values.
