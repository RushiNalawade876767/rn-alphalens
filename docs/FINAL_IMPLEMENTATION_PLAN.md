# Final implementation plan

This is an incremental plan, not a production-readiness declaration. The current product audit is in [FINAL_PRODUCT_AUDIT.md](FINAL_PRODUCT_AUDIT.md).

1. **Correct misleading existing flows.** Reproduce and fix screener reset/results inconsistency and discovery classifications; preserve explicit demo and unavailable states. Add focused browser/API regressions.
2. **Harden persistence and identity.** Provision a dedicated PostgreSQL database, apply migrations non-destructively, run multi-user isolation and concurrent session tests. Implement a real logout UX and review cookie/CSRF behavior. Never reuse an unknown shared database.
3. **Implement verifiable data ingestion.** Select licensed providers, normalize periods/basis/currencies, store source and retrieval versions, and add idempotent scheduling, retries and freshness. Test offline fixtures and provider sandboxes.
4. **Complete financial features.** Independently validate formulas and scoring; integrate hidden-gem rules and governance risk without presenting unavailable inputs as facts. Add source-aware confidence and comparable quarterly early-signal screening.
5. **Add user-owned thesis workflow.** Persist structured assumptions and risks, connect portfolio/watchlists and source-linked alerts, and require explicit user review before invalidation. Test ownership and persistence against PostgreSQL.
6. **Finish AI/document evidence.** Add document extraction, structured evidence-linked answers and validation; handle unavailable sources and provider failures. Verify with approved provider sandbox.
7. **Production readiness.** Review and remediate dependencies with compatible tested upgrades, complete security review, validate Vercel/Render configuration, backup/restore, responsive layouts and deployed health. Do not label production-ready without these checks.
8. **Run and report gates.** Execute relevant unit, API and browser tests plus build/typecheck; add database/provider/end-to-end coverage. Update the audit, limitations, implementation status and final completion report with actual results and blockers.

External prerequisites: dedicated PostgreSQL, licensed data and filing provider accounts, AI and email provider credentials, approved hosting and sufficient local disk space. Keep secrets in local configuration or a secret manager, never in the repository.
