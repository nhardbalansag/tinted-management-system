# Tint Shop Management System development plan

Phases are authorized individually. Each phase ships a working increment, documents its business rules and migrations, and passes lint, type checking, automated tests and a production build. The owner reviews each exit before authorizing the next phase.

## TM0 · Project foundation

| ID | Subphase | Deliverable and acceptance criterion |
| --- | --- | --- |
| TM0.1 | Repository and documentation | Verify the named repository and default branch. Establish engineering standards, phased plan, progress tracker, architecture, database design, business rules and test strategy before application code. Capture assumptions for owner review. |
| TM0.2 | Apps and shared packages | npm workspaces contain strict TypeScript React/Vite/Tailwind and Express apps, a shared calculation package, contracts and Zod validation. Clean install, lint, type checks and production build succeed. |
| TM0.3 | Persistence and migrations | Drizzle generates a committed baseline migration. SQLite opens a durable file with WAL and foreign keys, applies the migration on an empty database, and can safely rerun it while retaining data. |
| TM0.4 | Owner identity | Provision a single owner with an explicit setup command. Verify hashed passwords, successful and rejected sign-ins, persistent expiring sessions, protected routes and session revocation at sign-out. |
| TM0.5 | Application shell | Responsive sign-in and authenticated layout, collapsible sidebar, dashboard shell with empty states and settings defaults. Verify keyboard operation and a narrow layout. Future modules appear as planned navigation. |
| TM0.6 | Integration | Vite same-origin proxy and compiled Express serving the built SPA reach the same API and durable SQLite configuration. Verify database-aware health, public error boundaries and protected workspace settings. |
| TM0.7 | Developer workflow | Document environment configuration and first-run, development, migration, test and built-app commands. Run the exit audit and record PASS, FAIL or BLOCKED for each item. |

## TM1 · Materials management

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM1.1 | Catalog persistence | Migrate an existing TM0 database without changing owner, session or settings data. Add unit references and editable categories. |
| TM1.2 | Materials and suppliers | Create, search, filter, edit and delete catalog records through owner-only API and UI. Track film specifications and thresholds, separate reusable equipment from consumables, and protect referenced categories and suppliers. |
| TM1.3 | Conversion and costing | Normalize metric quantities and package sizes. Recalculate film area and unit costs when dimensions or cost change. The standard ₱9,000 film fixture gives 45.60 m², ₱300.00 per linear meter and ₱197.37 per m². |
| TM1.4 | Verification | Run lint, type checks, tests and a production build. Verify the live workflow at desktop and narrow widths and record the results before handoff. |

## TM2 · Inventory management

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM2.1 | Receipts and migration | Preserve TM1 data on upgrade. Record multi-line receipts, lot-specific costs and a ledger entry for every received lot or roll in one atomic transaction. |
| TM2.2 | Rolls, lots and movements | Show original and remaining quantities. Record material use, damage, wastage, supplier returns and count corrections. Reject negative stock and duplicate writes. Correct errors with linked reversals. |
| TM2.3 | Remnants and valuation | Save the measured rectangle from a removed film section and carry forward its share of cost. Reconcile remaining stock, remnant value and ledger deltas. Show low-stock alerts against catalog thresholds. |
| TM2.4 | Verification | Verify protected routes, a clean upgrade, real browser operations at desktop and narrow widths, lint, type checks, automated tests and a production build. |

## TM3 · Vehicle catalog

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM3.1 | Makes, models and variants | Upgrade without altering TM2 records. Manage makes and their models, save variants with a model year or range, generation, trim and body type, and search by vehicle. |
| TM3.2 | Reusable measurements | Store each named window’s position, dimensions in millimeters, quantity, per-edge allowance, optional status, film and VLT. Allow custom windows and custom vehicle bodies. |
| TM3.3 | References and editing | Save notes and an optional HTTPS image link. Keep existing measurement IDs during edits, reject stale updates, and protect referenced catalog records. |
| TM3.4 | Verification | Verify the owner-only API, migration, desktop and narrow UI, lint, type checks, tests and production build. |

## TM4 · Material calculation engine

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM4.1 | Inputs and area | Estimate saved vehicle windows or custom dimensions. Support optional windows, different films, quantity, per-edge allowances and wastage. Report measured glass, padded cuts and catalog cost separately. |
| TM4.2 | Stock layouts | Use rectangular shelf packing with each roll’s width and available length. Honor optional rotation and remnant preference, show placement and offcut dimensions, and surface any unplaced pieces. |
| TM4.3 | Actual usage and consumables | Price measured roll usage and whole remnants with inventory costs. Allocate consumables by oldest receipt first and report shortages. Calculation leaves inventory balances as recorded. |
| TM4.4 | Verification | Verify the authenticated API, deterministic costing and packing, desktop and narrow workflows, lint, type checks, tests and production build. |

## TM5 · Services and pricing

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM5.1 | Packages and migration | Upgrade TM4 data. Save packages with selected window coverage, film rules, consumable quantities, labor time, equipment, overhead and additional costs. |
| TM5.2 | Live costing | Cost vehicle measurements and materials from current records. Refresh when material prices, measurements, labor rates or draft quantities change. Report stock availability alongside catalog-based pricing. |
| TM5.3 | Pricing and discounts | Support four pricing methods, shop defaults, package and vehicle overrides, rounding, fixed and percentage discounts, and profit warnings. The ₱2,400 cost fixture with 50% markup produces a ₱3,600 price and 33.33% margin. |
| TM5.4 | Verification | Verify the authenticated API, migration, desktop and narrow workflows, lint, type checks, tests and production build. |

## TM6 · Customer management

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM6.1 | Profiles and migration | Upgrade TM5 while preserving existing data. Create and edit profiles with optional contact details, address and notes. Search customers by name, phone, email, make and model, or plate. |
| TM6.2 | Customer vehicles | Save one or more vehicles per customer, optionally linking a measurement template. Validate model year and plate, reject duplicate plates within a profile, and reject stale edits. |
| TM6.3 | Service history | Record past services with a date, optional customer vehicle, reference and notes. Show the most recent entries first and filter by vehicle. Scope history to the customer and require an owner session. |
| TM6.4 | Verification | Verify migration and replay, the protected API, desktop and narrow browser workflows, lint, type checks, tests and production build. |

## TM7 · Quotations

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM7.1 | Drafts and migration | Upgrade TM6 while retaining existing data. Create searchable drafts for a customer and optional vehicle. Quote multiple packages with individual discounts and refresh totals from current costs. |
| TM7.2 | Issue, revision and approval | Require current pricing, a shop name, validity, terms and warranty when issuing. Freeze price, inputs, costs and stock plans. Keep previous versions and decisions. Lock the version the customer approves. |
| TM7.3 | PDF downloads | The customer copy shows scope, warranty, prices, terms, validity and an acceptance line. The owner copy also shows costs, profit, suppliers, film cut dimensions and stock at issue. Both use the selected issued version. |
| TM7.4 | Verification | Verify migration replay, authenticated access, unchanged inventory, stable historical exports, desktop and narrow browser workflows, PDF layout, lint, types, tests and build. |

## TM8 · Job orders

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM8.1 | Conversion and scheduling | Upgrade TM7 and create one job per approved quote version. Record the installation date and track scheduled, in-progress, completed, cancelled and reversed states. |
| TM8.2 | Stock reservations | Reserve compatible rolls, remnants and supply lots against the approved requirements. Report shortages and allow replanning. Prevent other jobs and manual movements from using held stock. |
| TM8.3 | Actual usage and costing | Record measured roll lengths, whole remnants, supply usage and actual labor. Post usage, release holds and save the final cost in one transaction. Retries preserve one completion. Linked reversals keep the original record. |
| TM8.4 | Verification | Verify upgrade and replay, competing holds, rollback, costing, desktop and narrow workflows, lint, types, tests and build. |

## TM9 · Payments and expenses

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM9.1 | Job payments and balances | Upgrade TM8 while preserving completed jobs. Record deposits and partial payments by business date and payment method. Cap receipts at the open job balance and make retries safe. |
| TM9.2 | Refunds | Link refunds to their original payment. Cap cumulative refunds at the amount received. Recalculate open balances and amounts held after a cancellation or job reversal. |
| TM9.3 | Expenses and cash activity | Record operating expenses by category and reverse them through linked entries. Reconcile payments, refunds, expenses and reversals within an inclusive date range. |
| TM9.4 | Verification | Verify migration replay, authorization, simultaneous writes, balances, immutable history, desktop and narrow workflows, lint, type checks, tests and production build. |

## TM10 · Financial reporting

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM10.1 | Sales and operating results | Group completed sales and reversals by day, Monday-start week, month or year. Reconcile P&L to direct labor, consumed stock, operating expenses and stock losses using Manila business dates. |
| TM10.2 | Cash flow and supplier settlements | Add dated, immutable payments and refunds against stock purchases. Reconcile recorded customer, supplier and expense movement to the cash ledger. |
| TM10.3 | Inventory and business performance | Report historical stock value, stock purchases, net usage, wastage, profitability, outstanding completed-job balances and quotation conversion. Use live figures on the owner dashboard. |
| TM10.4 | Verification | Verify TM9 upgrade, owner-only access, historical reporting, settlement limits and reconciliation. Check desktop and narrow workflows and run lint, type checks, tests and the production build. |

## TM11 · Financial forecasting

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM11.1 | Contribution and vehicle targets | Calculate contribution, break-even vehicles and vehicles needed for monthly target profit in integer centavos. Handle zero and negative contribution and round targets up to whole vehicles. |
| TM11.2 | Monthly and annual simulations | Use editable PHP assumptions, compound monthly changes in volume and reconcile the first 12 months to annual revenue, costs and operating profit. Make example inputs identifiable. |
| TM11.3 | Verification | Match the documented ₱3,500 selling price scenario and test declining volume, unreachable targets, exact rounding and supported input ranges. Verify the compiled owner workspace on desktop and narrow displays. |

## TM12 · Security and reliability

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM12.1 | Owner access and recovery | Verify each private API boundary. Bound concurrent password verification and support a local masked password reset that revokes all existing sessions. |
| TM12.2 | Audit history | Record account and business events with time, action, record identifier and actor. Business events commit with their source changes and history is append-only. Provide an owner-only view. |
| TM12.3 | Backup and restore | Export a consistent standalone SQLite snapshot from a live workspace after owner reauthentication. Verify integrity and migrations, clear active sessions and restore to a new database. |
| TM12.4 | Verification | Replay the TM11 upgrade and restore a snapshot to an isolated API instance. Verify preserved business records, session revocation, failed writes and retries, and the Settings workflows on desktop and narrow screens. |

## TM13 · CNC integration

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM13.1 | Reserved film layouts | Store immutable cut-plan revisions when film is reserved or replanned. Use approved window measurements, allowance and orientation. Support existing open jobs using their current holds. |
| TM13.2 | Layout and pattern files | Download a versioned job JSON document, dimensioned SVG per sheet and a versioned vehicle pattern JSON file. Reject stale, incomplete or closed job exports. |
| TM13.3 | Offline handoff verification | Verify dimensions, units, offsets, remnant handling, orientation, pattern counts, legacy upgrades and read-only export behavior. Validate downloaded files offline and check the owner workflow on desktop and narrow screens. |

## TM14 · Production readiness

| ID | Subphase | Acceptance criterion |
| --- | --- | --- |
| TM14.1 | Deployment setup | Stage a standalone installation folder. Install production dependencies on Windows and verify migration, startup, health and owner sign-in. |
| TM14.2 | End-to-end verification | Reconcile the purchase, supplier payment, quote, job completion, customer payment, stock and reports. Restore a verified backup to a fresh database and compare records. |
| TM14.3 | Performance | Measure a representative workload with recorded data and concurrency. Verify the first-load bundle and static cache policy. |
| TM14.4 | Operations and release | Document setup, upgrades and recovery. Run lint, type checks, tests, build and desktop and narrow browser checks. |

## Business modules

| Phase | Depends on | Subphases and deliverable | Exit criteria |
| --- | --- | --- | --- |
| TM1 Materials | TM0 | Categories and units → film and supply records → suppliers and cost conversions | CRUD validates units and thresholds. A ₱9,000, 1.52 × 30 m roll yields 45.60 m², ₱300/linear m and ₱197.37/m². |
| TM2 Inventory | TM1 | Purchases and lots → individual rolls → stock movements, remnants and valuation | Purchases create lots and movements atomically. Roll balance, reusable remnants, adjustments, returns and low-stock views reconcile to the ledger. |
| TM3 Vehicles | TM0 | Makes/models → variants → measured windows and optional windows | Templates store reusable dimensions, quantity, cut allowance, film choices, optional windows, reference and notes. Validate custom dimensions. |
| TM4 Calculation | TM2, TM3 | Area estimation → rectangular shelf packing → stock and remnant selection | Template, custom and actual modes distinguish area from roll usage. Packing respects width, available length, orientation, allowances and wastage. Infeasible cases are explicit. |
| TM5 Services and pricing | TM1, TM4 | Packages and BOM → labor and overhead → four pricing modes and draft previews | Costs recompute from current requirements. Rounding, discounts, markup, margin and minimum-profit warnings match documented fixtures. |
| TM6 Customers | TM0, TM3 | Profiles → customer vehicles → transaction history | Relational customer and vehicle records support search and history, with access limited to authorized users. |
| TM7 Quotations | TM5, TM6 | Multi-service drafts → versioned issue/approval → customer and owner PDFs | Issued snapshots stay stable after price changes. Customer PDFs exclude supplier, profit and internal costs. Owner PDFs include cost, stock and film requirements. |
| TM8 Job orders | TM2, TM7 | Quote conversion → reservations and status → actual work and completion | Concurrent retries create one job and one completion. Stock cannot go negative. Estimated and actual usage, released reservations and job cost reconcile. |
| TM9 Payments and expenses | TM8 | Deposits and partial payments → refunds → categorized expenses | Balances and cash entries reconcile. Financial corrections produce reversals with audit history. |
| TM10 Reporting | TM2, TM8, TM9 | Revenue and COGS → cash flow and receivables → profitability and operating dashboard | Figures reconcile to completed jobs, payments, lots and expenses. Date filters use the business timezone. Cover inventory value, sales, P&L, profitability, conversion, wastage and receivables. |
| TM11 Forecasting | TM5, TM10 | Contribution and break-even → monthly and annual simulations | Fixtures verify break-even counts and monthly profit, including zero or negative contribution. Assumptions and currency are visible. |
| TM12 Security and reliability | TM10, TM11 | Authentication and authorization review → audit logs → backup and restore → regression suite | Verify authorization boundaries, backup consistency and restoration on a fresh instance. Verify audit trail and critical regression cases. |
| TM13 CNC integration | TM4, TM8 | Versioned cut-plan export → pattern metadata → AutoTint handoff interface | Export validates dimensions, units and orientation. Fixture tests verify offline operation and the future hardware contract. |
| TM14 Production readiness | TM12, TM13 | Deployment setup → full workflow and performance checks → operational documentation | Verify deployment, fresh install, recovery and representative load. Exercise purchase to payment and reporting on the chosen environment. |

## Owner decisions

Start with a single shop and a single owner. Use PHP and Asia/Manila. Confirm shop details, measurements, film orientation rules, minimum reusable offcut, prices, labor, warranty, taxes, quotation terms and inventory adjustments before the relevant phase. Review hosting and backup requirements before deployment.
