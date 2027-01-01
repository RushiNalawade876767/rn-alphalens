# Scoring Methodology

The opportunity score is an initial configurable weighted checklist, not a validated probability of investment success.

Default weights:

| Category | Weight |
|---|---:|
| Business quality | 20% |
| Financial strength | 15% |
| Growth quality | 15% |
| Cash-flow quality | 15% |
| Governance | 15% |
| Valuation | 10% |
| Competitive advantage | 5% |
| Capital allocation | 5% |

Each provided category score must be 0–100. The weighted score uses the configured total weight; unavailable categories contribute zero points and reduce `confidencePercent` according to the available weight. The response includes category-level contributions and missing categories so that incomplete data is visible.

Classification bands are Exceptional (90+), Strong (80–89), Promising (70–79), Watchlist (60–69), Weak (40–59), and High Risk (below 40). Hard governance or financial risk flags must remain visible separately; an aggregate score does not cancel them.

The hidden-gem filter checks market capitalization, ROCE, ROE, positive operating cash flow, operating margin, and debt/equity. Missing metrics produce an explicit missing-data reason and never pass the screen.
