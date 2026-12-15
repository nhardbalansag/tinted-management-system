# Implementation progress

## TM0 · Complete and verified

Verified on Windows with Node.js 24.12.0 and npm 11.6.2. The implementation uses a single owner, PHP and Asia/Manila. All smoke tests used a disposable SQLite database and a synthetic owner.

- [x] Verified the empty GitHub repository and its default main branch.
- [x] Wrote project standards, development plan and design documents before application code.
- [x] Initialized and built the npm workspaces.
- [x] Verified SQLite persistence, migration replay and enforced database constraints.
- [x] Verified local owner setup, login, expiry, persistence and revocation.
- [x] Verified the desktop and mobile application shell with keyboard navigation.
- [x] Verified the Vite API proxy and the compiled, same-origin Express app.
- [x] Recorded the exit audit and verification commands.

### Exit audit

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM0.1 Repository and documentation | PASS | Cloned the empty requested repository on main. Added AGENTS.md, DEVELOPMENT_PLAN.md, PROGRESS.md, README.md and the four design and verification documents under docs/. |
| TM0.2 Apps and shared packages | PASS | React/Vite/Tailwind and Express workspaces build with strict TypeScript. Shared packages provide API contracts, Zod validation and exact centavo rounding. Clean npm ci, lint, typecheck and build succeeded. |
| TM0.3 Persistence and migrations | PASS | Drizzle generated the baseline SQL and schema snapshot. The migration ran twice against an isolated file. Tests verified WAL, foreign keys, persisted owner and defaults, and one applied migration record after reopening. Regeneration reported no schema changes. |
| TM0.4 Owner identity | PASS | The setup CLI masked entry and confirmation. Tests verified singleton ownership, hashed passwords, rejected credentials, sign-in rate limiting, same-origin checks, hashed session tokens, restart persistence, expiry and sign-out revocation. |
| TM0.5 Application shell | PASS | Browser checks covered owner sign-in, desktop sidebar collapse and expansion by keyboard, a four-column view at 1366 px, and a 390 px layout with no horizontal overflow. The mobile menu opened from the keyboard, closed on Escape and navigated to settings. Dashboard cards and panels showed empty states. |
| TM0.6 Integration | PASS | Development returned HTTP 200 and database-aware health through the Vite proxy. The built app served a direct settings route and returned 401 on anonymous API access. Browser sign-in, settings reload and sign-out worked in the built app. Tests also verified public JSON errors and 503 health on missing defaults. |
| TM0.7 Developer workflow | PASS | README documents installation, environment defaults, SQLite setup, owner creation, development and the compiled app. All eight tests passed and npm audit reported zero known vulnerabilities. |

### Files delivered

| Location | Contents |
| --- | --- |
| Repository root | Engineering instructions, development plan, progress report, runbook, npm lockfile, environment example, ignored runtime paths, lint, TypeScript and Vitest configuration |
| apps/api | Express API, database-aware health, owner setup and sessions, runtime configuration, SQLite access and Drizzle migration |
| apps/web | React entry point, responsive layout, sign-in, dashboard and settings |
| packages | Shared contracts, Zod schemas and calculation primitives |
| docs and tests | Architecture, database design, business rules, testing strategy and eight automated tests |

The production build succeeded. Rollup reported two annotation warnings from Zod and stripped the affected comments. Future phases cover role-based access, password recovery, backups, domain modules and deployment.

## TM1 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM1.1 Catalog persistence | PASS | The Drizzle migration upgrades a TM0 database and replays cleanly. The test preserved the owner, an existing session, and workspace settings. The migration seeded seven unit codes and three editable categories. |
| TM1.2 Materials and suppliers | PASS | Owner-only API tests covered create, search, filter, pagination, update and delete. They verified duplicate detection, invalid unit and threshold rejection, and reference protection for categories and suppliers. Browser checks created a category and supplier, linked the supplier to a film, edited the film by keyboard, and filtered the catalog. |
| TM1.3 Conversion and costing | PASS | Automated and browser checks confirmed that a ₱9,000 roll measuring 1.52 × 30 m gives 45.60 m², ₱300.00 per linear meter and ₱197.37 per m². Browser edits updated the preview and the saved rates. The tests also covered liquid and piece costs. |
| TM1.4 Verification | PASS | Linters, type checks, 12 tests and the production build passed. npm audit reported zero known vulnerabilities. The browser verified a narrow layout with a scrollable table and no page-wide overflow. The compiled app served a direct Materials route and loaded the film saved in the development browser. |

The material catalog stores default purchase costs, conversions and low-stock thresholds. The build retained the two Rollup annotation warnings from Zod recorded in TM0.

## TM2 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM2.1 Receipts and migration | PASS | Upgraded an existing TM1 database and replayed migrations while preserving its material data. A two-line inventory receipt created two individually costed rolls and one liquid lot. An invalid second line rolled back the entire receipt. |
| TM2.2 Rolls, lots and movements | PASS | Tested receipt and movement retries, refusal of conflicting retry keys, competing deductions, supplier returns, damage, count increases, append-only history, and linked reversals. An inventory reference protected the material’s stock unit and prevented deletion. |
| TM2.3 Remnants and valuation | PASS | Receipt value, remaining lot value, remnant value and movement deltas reconciled to the centavo. A browser test received a ₱9,000 roll, recorded a 6 m cut and a 1 m² remnant, saw ₱7,397.37 in stock value and a low-stock alert at 24 m, then reversed the cut and restored ₱9,000.00. |
| TM2.4 Verification | PASS | Lint, type checks, all 14 tests and the production build passed. npm audit reported zero known vulnerabilities. Desktop and narrow browser checks verified receipt details, keyboard controls, the scrollable table, the dashboard alert and the reversal. The compiled app served a direct inventory route and read the same persisted ledger. |

Each film-use movement supports one reusable rectangular remnant, valued separately from usable roll length. The build retained two upstream Zod annotation warnings.

## TM3 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM3.1 Makes, models and variants | PASS | An upgrade from TM2 preserved the existing material, purchase and roll. API and browser checks created a make, model and multi-year variant, then looked it up by model year and body type. |
| TM3.2 Reusable measurements | PASS | Saved standard and custom windows with measured dimensions, quantities, per-edge allowances, optional status, film and VLT. API tests rejected fractional millimeters, reversed year ranges and non-film assignments. |
| TM3.3 References and editing | PASS | Verified installation notes and HTTPS image links. Saved window IDs survived edits and stale revisions returned conflicts. The database protected the referenced make, model and film. |
| TM3.4 Verification | PASS | Lint, type checks, all 16 tests and the production build passed. npm audit reported zero known vulnerabilities. Desktop and narrow browser checks confirmed creation, viewing, filtering and editing. The compiled app served the vehicle route, protected its API and read back a 1462 mm measurement with its 22.5% VLT. |

TM3 starts with an empty vehicle catalog. Reference images are stored as HTTPS links. The build retained two upstream Zod annotation warnings.

## TM4 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM4.1 Inputs and area | PASS | The authenticated API calculated a saved template and custom measurements. Tests verified measured area, two-sided allowance on each axis, waste, piece counts, separate film groups, and centavo pricing from the catalog. |
| TM4.2 Stock layouts | PASS | Tests checked side-by-side placement, roll width, available length, waste buffer, opt-in rotation, remnant preference and minimum offcut sizes. The browser verified a 0.572 m draw for two pieces, an 8 × 52 cm offcut, and remnant reuse for an optional window. An oversized custom piece was reported as unplaced until rotation was enabled. |
| TM4.3 Actual usage and consumables | PASS | Tests verified lot-specific costs, oldest-first supply allocation, short stock, and duplicate usage rejection. The compiled app returned ₱583.57 for measured film, a whole remnant and consumables with the same roll balance and ledger afterward. |
| TM4.4 Verification | PASS | All 21 tests, lint, type checks and production build passed. npm audit reported zero known vulnerabilities. Desktop and narrow browser checks covered all three modes and the cut layout. Drizzle reported no schema changes. |

The calculator starts with a 10% waste buffer and a 100 mm minimum offcut edge. Its rectangular shelf layout estimates material usage. The build retained two upstream Zod annotation warnings.

## TM5 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM5.1 Service packages | PASS | The Drizzle migration upgraded TM4 and preserved its data. API tests covered window coverage, consumable quantities and units, package and vehicle rules, reference protection and stale edits. The browser saved a package and reopened its persisted vehicle override. |
| TM5.2 Full service costing | PASS | Tests recalculated estimates from current vehicle dimensions, film and consumable costs, and labor rates. The browser displayed ₱2,400.00 in total cost, including ₱1,500.00 of film, ₱150.00 of consumables, ₱600.00 of labor and ₱150.00 of overhead. Changing labor time to 90 minutes lowered the estimate to ₱2,250.00. |
| TM5.3 Pricing rules and warnings | PASS | Tests covered all four pricing methods, rule precedence, list-price rounding, and fixed and percentage discounts. The browser showed ₱3,600.00 at 50% markup and a 33.33% margin. A 40% discount showed a ₱240.00 loss and all three configured warnings. A saved vehicle override took precedence at ₱3,300.00. |
| TM5.4 Verification | PASS | Lint, type checks, all 27 tests and the production build passed. Drizzle reported no schema changes and npm audit found zero known vulnerabilities. The compiled app served the direct Services route. Browser checks covered pricing defaults, labor rates, package editing, the live preview at desktop and 390 px widths, calculator navigation and sign-out. |

The shop starts with 0% markup, a ₱0 minimum profit, a 100% discount warning threshold and centavo rounding. Catalog-based estimates and stock coverage appear separately in the live preview. The build retained two upstream Zod annotation warnings.

## TM6 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM6.1 Profiles and migration | PASS | The TM5 database upgraded and replayed while preserving the owner, vehicle catalog and pricing defaults. API and browser checks created and edited a profile. The directory matched names, phone numbers, email, make and model, and normalized plates. |
| TM6.2 Customer vehicles | PASS | API tests verified custom vehicles, template links, model-year validation, normalized plate uniqueness, customer ownership and stale-edit conflicts. The browser linked a saved template, edited the vehicle on mobile and reopened the persisted details after reload. |
| TM6.3 Service history | PASS | The browser recorded two dated services, showed them newest first and filtered them by vehicle. API tests verified date validation, pagination, owner access, sign-out revocation, database-level customer and vehicle scope, and persistence after reopening SQLite. |
| TM6.4 Verification | PASS | Lint, type checks, all 29 tests and the production build passed. Drizzle regeneration reported no schema changes and npm audit reported zero known vulnerabilities. The compiled app served a direct profile route. Desktop and 390 px browser workflows passed, with no page-wide horizontal overflow on the directory or profile. |

The service history accepts manually recorded past installations and inspections. Quotations, job orders and payments follow in later phases. The production build retained two upstream Zod annotation warnings.

## TM7 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM7.1 Drafts and migration | PASS | Upgraded and replayed a TM6 database while preserving its customers and pricing defaults. Browser and API checks priced a two-service draft at ₱3,640.00 after ₱460.00 in discounts. The estimate reported a supply shortage after the first service used part of the same lot. Stock balances and the ledger stayed as recorded. |
| TM7.2 Issue, revision and approval | PASS | API tests rejected stale drafts and price previews, protected issued rows, and kept earlier decisions. The browser issued version 1, revised and issued version 2 at ₱3,690.00, reopened version 1 at its original price, and recorded approval of version 2. Approval survived reload. |
| TM7.3 PDF downloads | PASS | The authenticated routes delivered two PDF exports for the selected version. Automated tests compared the original exports byte for byte after revision. Text extraction and rendered-page inspection confirmed the customer copy showed the offer and acceptance and excluded supplier, purchase cost, profit and other internal details. The owner copy showed those details, cut dimensions and stock coverage. |
| TM7.4 Verification | PASS | Lint, type checks, all 31 tests and the production build passed. Drizzle regeneration reported no schema changes and npm audit reported zero known vulnerabilities. The compiled app served the quotation route. Desktop and 390 px browser checks covered the draft, issue, revision, approval and search. |

Quotation approval records a decision received outside the app. Job-order creation follows in TM8. The build retained two upstream Zod annotation warnings.

## TM8 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM8.1 Conversion and scheduling | PASS | Upgraded and replayed TM7 while preserving its quotation. API tests rejected unapproved conversion and returned the same job for concurrent requests. The browser converted an approved version, scheduled the installation and started work. |
| TM8.2 Stock reservations | PASS | Competing jobs could only reserve the remaining roll length and supply quantity. The API and SQLite guards rejected changes to held rolls and remnants. Restock and replan cleared shortages, cancellation released holds, and the browser showed the reservation linked from Inventory. |
| TM8.3 Actual usage and costing | PASS | A failed offcut entry rolled back the entire transaction. Concurrent retries produced one immutable completion. The browser recorded 3 m of film, 0.4 L of supply, a 500 × 1000 mm offcut and 90 minutes of labor. The cost was ₱902.34 and the unused holds were released. A linked reversal restored stock and retained the original cost. |
| TM8.4 Verification | PASS | Lint, type checks, all 34 tests and the production build passed. Drizzle regeneration reported no schema changes and npm audit found zero known vulnerabilities. The compiled app served the job route. Desktop and 390 px browser checks covered the job and inventory views, persistence and the completion form. |

Completion uses actual material and labor costs with the approved equipment, overhead and additional allocations. Payment handling follows in TM9. The build retained two upstream Zod annotation warnings.

## TM9 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM9.1 Job payments and balances | PASS | Upgraded and replayed TM8 while preserving completed-job sales and costs. Owner-only API tests verified centavos, dates, deposits, partial payments and idempotent writes. Competing receipts could not exceed the approved balance. |
| TM9.2 Refunds | PASS | Tests linked refunds to the original payment, rejected cross-job and excess refunds, and reconciled amounts due after cancellation or reversal. The browser recorded a ₱500 deposit, a ₱700 installment and a ₱200 refund, leaving ₱500 due on a ₱1,500 job. |
| TM9.3 Expenses and cash activity | PASS | Verified category creation and rename, retention of the posted category name, one linked expense reversal and immutable originals. The browser recorded and reversed a ₱300 operating expense. Net recorded movement was ₱700 before the reversal date and ₱1,000 across all dates. |
| TM9.4 Verification | PASS | Lint, type checks, all 37 tests and the production build passed. Drizzle regeneration reported no schema changes and npm audit found zero known vulnerabilities. The compiled app served Finances directly. Desktop and 390 px browser checks covered deposits, refunds, categorized expenses, reversals and cash activity after reload. |

Payments and refunds record cash movements and keep job sales separate. Corrected entries remain linked to their originals. The build retained two upstream Zod annotation warnings.

## TM10 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM10.1 Sales and operating results | PASS | Synthetic fixtures matched job sales, material use and labor to P&L at Manila midnight and posted later corrections in their own period. Verified daily, Monday-start weekly, monthly and annual grouping. |
| TM10.2 Cash flow and supplier settlements | PASS | Owner-only, immutable settlements enforce purchase and refund limits and replay safely. A ₱400 payment and ₱100 refund on a ₱1,000 receipt left ₱700 outstanding. The browser showed ₱200 net cash movement alongside a separate ₱500 customer deposit. |
| TM10.3 Inventory and business performance | PASS | Tests reconciled the stock ledger, saved offcuts, damage reversal, wastage, allocated service and film costs, vehicle categories, receivables and quotation versions. The dashboard showed ₱1,500 sales, ₱150 direct material cost, ₱1,350 operating profit and ₱850 inventory value from an isolated fixture. |
| TM10.4 Verification | PASS | TM9 migrated twice with existing payments preserved. Lint, type checks, all 39 tests and the production build passed. Drizzle regeneration found no schema changes. npm audit found zero known vulnerabilities. The compiled app served Reports directly. Desktop and 390 px checks verified report sections, grouped sales, the chart, horizontally scrollable tables and supplier settlements. |

Earlier quotations with no saved vehicle body appear as Unclassified. Prior supplier payments can be entered using their original dates. The production build retained two upstream Zod annotation warnings.

## TM11 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM11.1 Contribution and vehicle targets | PASS | The documented example showed ₱1,500 contribution per vehicle, break-even at 10 vehicles and 44 vehicles to reach the ₱50,000 monthly profit target. Tests verified exact centavos, whole-vehicle rounding and unreachable targets at zero or negative contribution. |
| TM11.2 Monthly and annual simulations | PASS | At 30 vehicles per month, the example projected ₱105,000 first-month revenue, ₱30,000 first-month operating profit and ₱360,000 annual operating profit. In the browser, changing monthly volume by +5% produced 51 vehicles in month 12. Changing it by −10% produced 9 vehicles and a ₱1,500 operating loss in that month. |
| TM11.3 Verification | PASS | Lint, type checks, all 43 tests and the production build passed. Drizzle regeneration found no schema changes and npm audit found zero known vulnerabilities. Desktop and 390 px checks confirmed owner sign-in, forecast navigation, numeric validation, the profit chart and the scrollable 12-month table. |

Forecasts use page-local assumptions and constant prices, variable costs per vehicle and fixed monthly expenses. The production build retained two upstream Zod annotation warnings.

## TM12 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM12.1 Owner access and recovery | PASS | The private-route regression matrix denied anonymous reads and writes. The password verification limit rejected excess concurrent checks. Local recovery revoked all sessions and required the new password for sign-in. |
| TM12.2 Audit history | PASS | Upgrade preserved TM11 data and started audit history at migration. Tests verified append-only entries, rollback of failed writes and one audit event per successful financial or job retry. Settings filtered owner and system activity by record type. |
| TM12.3 Backup and restore | PASS | Exported a live WAL workspace after password confirmation. The snapshot passed integrity checks and had zero sessions. Restore rejected unrelated files and occupied destinations. A clean instance retained inventory value, completed jobs and customer and supplier payments. The browser download also restored successfully through the CLI. |
| TM12.4 Verification | PASS | Lint, type checks, all 47 tests and the production build passed. Drizzle regeneration found no schema changes and npm audit found zero known vulnerabilities. Desktop and 390 px browser checks covered Settings, audit filtering, password confirmation and the backup dialog. |

Restore publishes a new SQLite file and requires a fresh sign-in. The build retained two upstream Zod annotation warnings.

## TM13 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM13.1 Reserved film layouts | PASS | Immutable revisions were saved with reservation changes. Fixtures used the approved dimensions after a template edit, placed permitted rotations and a remnant, and accounted for successive offsets on the same roll. The TM12 upgrade replayed and an earlier job generated a layout from existing holds. |
| TM13.2 Layout and pattern files | PASS | Owner-only exports rejected incomplete, stale and closed plans. Verified JSON job and vehicle files and per-sheet SVG. Downloading preserved the inventory quantities, movements and reservation rows. |
| TM13.3 Offline handoff verification | PASS | Both JSON files downloaded in the browser passed offline validation. The SVG and JSON agreed on the 1,000 × 462 mm sheet and both 500 × 420 mm blanks. Desktop and 390 px checks covered job downloads and vehicle metadata. Lint, type checks, all 53 tests and the production build passed. Drizzle regeneration found no schema changes and npm audit found zero known vulnerabilities. |

The exports describe rectangular blanks in millimetres. AutoTint lists machine import as a future milestone. The build retained two upstream Zod annotation warnings. [AutoTint roadmap](https://github.com/nhardbalansag/autotint-cnc/blob/main/docs/ROADMAP.md)

## TM14 · Complete and verified

| Requirement | Status | Evidence |
| --- | --- | --- |
| TM14.1 Deployment setup | PASS | Built from a clean source archive on Windows with Node.js 24.12.0 and npm 11.6.2. The staged release installed with `npm ci --omit=dev`. The compiled migration replayed, the server returned ready, the staged `npm start` worked with a local `.env`, and the owner signed in. |
| TM14.2 End-to-end verification | PASS | Purchased 10 rolls, settled the purchase, and issued, approved, installed and paid 200 synthetic jobs. Verified a quotation PDF, a CNC export through the compiled validator, and an idempotent payment retry. Reconciled ₱360,000 sales, ₱315,650 net operating profit, ₱329,650 net cash and ₱18,000 stock value. A live backup restored to a fresh database with identical reports and stock, and a fresh login was required. |
| TM14.3 Performance | PASS | The installed release served 120 mixed reads with four concurrent clients at 31.4 ms median and 43.0 ms p95 on loopback. The entry JavaScript fell from 499.78 kB to 441.87 kB. Verified immutable caching for fingerprinted assets, HTML revalidation and a 404 for a missing chunk. |
| TM14.4 Operations and release | PASS | Lint, type checks, all 53 tests and the production build passed from the clean archive. Drizzle reported no schema changes and npm audit found zero known vulnerabilities. Desktop checks verified that Materials, Inventory and Vehicles load and preserve sidebar state. At a 390 px viewport, mobile navigation opened Reports and reload preserved the route without horizontal page overflow. |

TM0 through TM14 are complete. Deployment was verified with synthetic data on an isolated Windows installation. Live shop configuration remains a rollout step. The build retained two upstream Zod annotation warnings, and the native SQLite dependency still brings in the deprecated `prebuild-install` helper. [Deployment and recovery guide](docs/DEPLOYMENT.md)

### Vercel frontend output

Fixed `STATIC_BUILD_NO_OUT_DIR` by setting the Vercel output to `apps/web/dist`. Lint, type checks, all 53 tests and the production build passed. Confirmed the configured directory contains the generated `index.html` and JavaScript assets. Authenticated shop workflows require the Express API and its persistent SQLite database.

## Browser workspace conversion

The Vercel build now serves the React app as static files. The browser runs the existing workspace commands and SQLite queries, then saves committed changes in IndexedDB. Settings provides SQLite backup and restore. The browser opens directly into the workspace. [Craft Business Manager reference](https://github.com/nhardbalansag/craft-business-manager)

- Lint, type checks, all 55 tests and the production build passed. Automated checks rejected conflicting browser saves, preserved records after an invalid import and verified that a legacy import keeps shop records while clearing credentials.
- Built-app browser checks covered supplier creation, persistence across reload, backup download and restore, and report navigation at 390 px. A synthetic legacy backup restored ₱1,800 sales and ₱1,230 operating profit. Customer and owner PDF downloads both produced valid PDF files.
- The original server remains available for legacy recovery and regression checks. The production build retains two upstream Zod annotations and reports the on-demand PDF chunk above 500 kB.

## Starter catalogs and custom glass

- Added a bundled Philippine vehicle catalog with 528 make-and-model pairs across 48 makes, represented by 542 body and year entries from 2014 through 2026. Selecting a model and year opens a workspace template. A regression test verified that reopening a model preserves existing measurements and reuses make and model records regardless of letter case.
- Added 33 generic tint presets for vehicle, architectural and marine work. The editor fills the film name, code, type and example VLT. Roll dimensions and costs come from the purchased product.
- Added named starters for custom panes in Calculator, including house and building glass, doors, yachts and electric carts. The browser check saved a synthetic 35% film and calculated 2.00 m² and ₱394.74 for a 100 × 200 cm glass door at zero waste. It also confirmed the 2026 Honda Prelude filters and template flow and the four marine tint presets.
- Lint, type checks, all 56 tests and the static production build passed. Vercel serves the catalogs with the React app. The build retains two upstream Zod annotations and the on-demand PDF chunk size warning.

## Published vehicle glass dimensions

- Added 45 published pane sizes across 39 fitments and 33 models. Each entry links to the glass supplier listing or shipment description and gives the part reference, fitment and supported years.
- The Philippine catalog can filter to models with published sizes. Selecting a year shows the corresponding panes. The optional import fills an empty template with the listed panes and retains existing measurements.
- Lint, type checks, all 58 tests and the static production build passed. The browser showed the 2018 Innova AN140 windshield at 1450 × 1057 mm and rear windshield at 1465 × 487 mm, hid the sizes for 2014, and saved both 2018 panes as optional. Tests verified that importing preserves shop notes and later measurement edits. The build retains the upstream Zod and PDF chunk size warnings.

## Vehicle glass display units

- Added **Display units** to published glass dimensions and saved template previews. Width and height can be shown in millimeters, centimeters or inches. Inch values display to two decimal places, and imports continue to store whole millimeters.
- Lint, type checks, all 58 tests and the production build passed. The browser showed the Innova windshield as 1450 × 1057 mm, 145 × 105.7 cm and 57.09 × 41.61 in. Importing with inches selected retained the original millimeter dimensions in the saved template. The build retains the existing warnings.

## Pre-installation inspection checklists

- Added editable inspection presets for cars, e-bikes, house windows and doors, and office windows and doors. The checklist records the condition of each area, damage and photo references, and has printed name, signature and date lines for the property owner and installer.
- Added a print layout and a browser-generated A4 PDF download. Drafts live on the checklist page. Users can print a blank checklist for handwriting or enter the findings before printing.
- Lint, type checks, all 58 tests and the production build passed. The browser verified the property presets, a custom door area, the damage status and both signers in preview, and a completed PDF download. Rendered and inspected the four one-page blank presets, the downloaded office example, and a two-page office example with repeating table headings and both signature blocks together. The build retains the existing warnings.

## Pre-installation operation checks

- Added 15 operation checks for cars and seven for e-bikes. House and office presets now check movement of windows and doors and whether latches and locks engage. Operation results have their own choices and notes in the editor, preview, print layout and downloaded PDF.
- Lint, type checks, all 58 tests and the production build passed. The browser recorded a window issue, working headlights, existing windshield damage and a custom check marked N/A. Reviewed the downloaded PDF and all four blank presets. The car and e-bike presets use two A4 pages, and the house and office presets fit on one. Both signatures stay together on the final page.

## Anda Motors material presets

- Added 15 automotive window tint rolls at 1.52 × 30 m and one 1.52 × 15 m clear paint protection film roll as a length-tracked consumable. Matched all 16 product codes, dimensions and listing links to the supplied HTML. The attachment contains the first results page and two tint tools. [Anda Motors tint listings](https://www.andamotors.ph/index.php?g=Portal&m=Search&a=index&keyword=tint&p=1)
- Added product code search and source filtering under **Materials → Tint presets**. The editor prefills the listed roll dimensions and supported film types. The listing leaves purchase price and VLT unspecified, and gives conflicting shade names for KY-08BK20. Those details can be confirmed from the purchased product before saving.
- Lint, type checks, all 58 tests and the production build passed. The browser verified all 16 source results, code search, the generic architectural filter, and saving a sample tint roll and PPF roll. The build retains the existing Zod and PDF chunk warnings.
