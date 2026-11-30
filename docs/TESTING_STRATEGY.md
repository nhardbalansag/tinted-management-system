# Testing strategy

Run npm run lint, npm run typecheck, npm test and npm run build from the checkout root. Vitest runs pure calculation and validation tests together with HTTP API tests backed by fresh temporary SQLite databases. Tests use synthetic owner credentials and disposable files. The committed migrations should work on a clean database and on repeat runs.

TM0 verification covers configuration, native SQLite foreign keys and WAL, durable bootstrap defaults, protected settings, cookie/session lifecycle and separate development and compiled web/API integration. Check the authenticated shell at desktop and mobile widths and exercise its keyboard controls.

Business-phase coverage will add fixture-based monetary calculations, units, packing edge cases, stock contention and idempotent job completion. Add comparisons for customer/owner PDF data and ledger reconciliation. Verify restore against an isolated database before TM12 exit. The progress tracker records observed results and phase status.
