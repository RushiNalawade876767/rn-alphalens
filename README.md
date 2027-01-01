# RN AlphaLens

RN AlphaLens is a React and TypeScript Indian equity research terminal for fundamental discovery, valuation, governance intelligence, screening, portfolio research, and AI-assisted analysis.

## Development

```powershell
npm install
npm run dev:api
npm run dev:web
```

The API runs at `http://localhost:4000` and the web app at `http://localhost:5173`.

## Demo data notice

All preloaded financial values are clearly identified development fixtures. They are not live market data and must not be presented as investment information.

## Environment

Create the root `.env` from the example before running the API:

```powershell
Copy-Item .env.example .env
```

The API loads that root file on startup. For local development, start PostgreSQL and Redis with `docker compose up -d postgres redis`, then run `npm run db:generate` and `npm run db:deploy`. Replace the example JWT secret with a random value before using the app beyond local development. Production startup requires PostgreSQL and a JWT secret of at least 32 characters; it refuses to start if the database is unavailable.

Set licensed market-data and optional AI provider credentials only in the local `.env`. Do not commit the file or use demo financial values as investment information.
