# Data-source status and provenance

## Current behavior

`GET /api/v1/data/status` reports demo mode and currently unconfigured NSE, BSE, and licensed market-provider sources. Each source has `lastSuccessfulUpdate: null` until a real ingestion integration reports a successful timestamp. The web Data Sources page displays these states and can retry the status request; it does not initiate a market-data refresh.

`POST /api/v1/data/refresh` returns `503 DATA_PROVIDER_NOT_CONFIGURED` while no provider is configured. No refresh is queued. Company, market-breadth, and financial fixtures are illustrative only; dashboard index metrics and live governance conclusions are shown as unavailable.

## Provider integration requirements

Before enabling a source, choose a licensed provider and confirm usage/display rights. Store credentials outside source control. For every ingested value, retain provider/source identity, retrieval time, source reporting period, units, and any corrections/version information. Surface stale or missing records instead of carrying forward values as current. Keep provider outages distinct from valid zero/negative measurements.

Live provider adapters, scheduled ingestion, filing verification, and provider-backed freshness are not implemented. Do not interpret demo fixtures or user-entered governance evidence as independently verified information.
