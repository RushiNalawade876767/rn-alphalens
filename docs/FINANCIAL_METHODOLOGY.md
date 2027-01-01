# Financial Methodology

The calculation package is deterministic and independent of UI or provider code. Inputs must use consistent currencies and units; unavailable or invalid ratios return `null` rather than a favorable default.

## Core metrics

- CAGR: `(ending value / starting value) ^ (1 / years) - 1`; requires a positive starting value, non-negative ending value, and positive duration. A zero ending value is a valid -100% CAGR.
- ROE: net profit divided by positive average shareholders' equity; non-positive equity is not treated as a meaningful return.
- ROCE: EBIT divided by positive average capital employed.
- ROA: net profit divided by average total assets.
- Operating, net-profit, and gross margins: respective profit measure divided by positive revenue.
- FCF: operating cash flow less positive capex amount.
- CFO/PAT and FCF/PAT are returned only when PAT is positive.
- PEG is unavailable for non-positive PE or non-positive EPS growth.
- Hidden-gem screening rejects negative debt-to-equity rather than treating it as low leverage.

## DCF model

The FCFF model projects revenue for 1–50 years. EBIT margin and tax rate are applied to projected revenue. Depreciation, capex, and change in working capital are projected at constant base-year intensity relative to revenue. FCFF is discounted at WACC; terminal value uses the Gordon growth formula and is invalid unless WACC exceeds terminal growth. Equity value is enterprise value less net debt, divided by positive diluted shares outstanding.

This simplified model does not estimate WACC, normalize cyclicality, account for stock-based compensation, or independently validate management forecasts. Treat outputs as assumption-sensitive analytical estimates, not investment advice.

## Data semantics

Do not combine consolidated and standalone reporting bases. Keep source, reporting period, retrieval timestamp, currency, and unit with each observation. A missing input is not zero.
Opportunity scores with any missing positively weighted category are labeled "Insufficient Data"; the numeric score and coverage remain visible.
