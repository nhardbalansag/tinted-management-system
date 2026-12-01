# Testing strategy

Run npm run lint, npm run typecheck, npm test and npm run build from the checkout root. Vitest runs pure calculation and validation tests together with HTTP API tests backed by fresh temporary SQLite databases. Tests use synthetic owner credentials and disposable files. The committed migrations should work on a clean database and on repeat runs.

TM0 verification covers configuration, native SQLite foreign keys and WAL, durable bootstrap defaults, protected settings, cookie/session lifecycle and separate development and compiled web/API integration. Check the authenticated shell at desktop and mobile widths and exercise its keyboard controls.

TM1 checks exact decimal conversion and centavo rounding for film and supplies. Its SQLite and HTTP tests verify a TM0-to-TM1 upgrade, owner-only catalog access, CRUD, filtering, pagination, validation, calculated costs and the restriction on deleting referenced records. Browser checks use an isolated database and cover the film cost preview and the narrow catalog layout.

TM2 tests verify upgrades, atomic multi-line receipts, centavo allocation, idempotency, competing stock deductions, low-stock thresholds, remnant valuation and reversals. Browser checks exercise receipts, a roll movement and dashboard alerts using an isolated database.

TM3 tests verify the upgrade from a database with existing inventory, protected catalog access, measurement validation, year and body filters, film relationships, revision conflicts, and window identity across edits. Browser smoke tests use a disposable database with synthetic vehicle entries.

TM4 tests exercise exact area and stock costing, shelf placement, orientation, roll-length constraints, remnant preference, offcut thresholds, film separation, FIFO consumable costing, and the read-only estimate endpoint in all modes.

TM5 tests verify the pricing methods, integer rounding, discounts, warning thresholds, precedence, and the sample ₱2,400 cost and ₱3,600 selling price. API tests cover existing-data migration and recalculation after material, measurement, labor and consumable changes.

TM6 checks upgrading a TM5 database, persisted profiles and vehicles, normalized contact and plate lookup, stale writes, protected template links, owner-only access and customer-scoped service history. Check the directory and profile at desktop and narrow widths using synthetic records.

TM7 verifies a TM6 upgrade, shared stock coverage, discounts and totals, stale issue detection, immutable versions, approval of the current version, scoped PDF downloads, and unchanged lot balances and movement history. Compare PDF text and inspect rendered pages from an isolated quotation fixture.

TM8 verifies migration replay, approved-only conversion, concurrent conversion and completion retries, reservation capacity, restock and replan, cancellation, actual usage with offcut credits, frozen labor rates, protected stock movements and atomic completion and reversal. Browser checks exercise the compiled job and inventory views at desktop and narrow widths.

TM9 tests preserve completed jobs on upgrade, enforce the owner session, exercise concurrent deposits and competing receipts, cap refunds, preserve expense categories and reversals, and reconcile cash dates without changing job sales. Verify the payment and expense entry points in the desktop and narrow compiled app. Verify restore against an isolated database before TM12 exit. The progress tracker records observed results and phase status.

TM10 tests check Manila date boundaries with fixtures on both sides of midnight, dated job and expense reversals, reconciled service and film allocations, offcut valuation and historical receivables. Verify TM9 upgrade and replay, owner-only reports, supplier settlement limits and idempotency, and recorded cash reconciliation. Check the report filters and dashboard in the desktop and narrow compiled app.

TM11 tests match the documented sample, positive and negative growth, half-up vehicle rounding, annual reconciliation, zero and negative contribution, and invalid or maximum inputs. In the compiled Forecast page, verify the sample, edit the assumptions and check the chart and monthly table at desktop and mobile widths.

TM12 tests verify TM11 upgrade and replay, owner-only read and write routes, password-reset revocation, bounded password verification, and audit rollback, replay and immutability. Recovery tests export a populated WAL database, check headers and omitted sessions, reject unrelated files and occupied paths, and authenticate against a fresh instance with recovered shop records. In the compiled Settings page, exercise backup password confirmation and audit filtering at desktop and narrow widths.

TM13 fixtures cover unit validation, dimensions, rotation, non-overlap, film and piece reconciliation, complete and incomplete layouts, remnant and roll offsets, frozen measurements and revision checks. Verify the TM12 upgrade with an existing job, the owner API boundaries and unchanged stock during download. Validate JSON exports offline and inspect the exact SVG geometry.

TM14 adds a compiled-release verifier. It starts the staged server with an isolated database, verifies the workflow from inventory receipt to customer payment and reporting, then reconciles the results after restoring to another database. The default run records the entry bundle size and mixed-read latency across 120 requests with four concurrent clients, 200 completed jobs and 10 rolls. [Deployment and verification commands](DEPLOYMENT.md)
