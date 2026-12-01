# Database design

## TM0 tables

| Table | Purpose | Integrity |
| --- | --- | --- |
| users | Owner identity, email, versioned password hash and creation instant | One owner, enforced by a singleton primary key. Unique normalized email. |
| sessions | Server-side session token digest, owner ID and expiry | Foreign key with cascade delete, an expiry index and primary key on the token digest. |
| settings | Business defaults | Singleton primary key. The baseline inserts PHP and Asia/Manila. |

Drizzle schema lives in apps/api/src/database/schema.ts and generated SQL and metadata live in apps/api/drizzle. Run migrations before starting the server or the owner setup command. Each SQLite connection enables foreign keys and a bounded busy timeout. File databases use WAL. Store instants as Unix epoch milliseconds and keep the database, WAL and SHM files together. Store the live database in a local directory outside cloud synchronization when working from a synced checkout.

## TM1 tables

| Table | Purpose | Integrity |
| --- | --- | --- |
| material_categories | Editable groupings for the material catalog | Case-insensitive uniqueness for standard ASCII names. Materials require a category. |
| units | Fixed codes for millimeters, meters, milliliters, liters, pieces, rolls and packs | Materials reference base stock and purchase unit codes. |
| suppliers | Company and contact details | A supplier is optional on the material. Referenced suppliers remain available until their material links are removed. |
| materials | Film, consumable supplies and reusable equipment with catalog costs, dimensions and thresholds | Unique normalized code, category and supplier foreign keys, compatible purchase units, and checks for valid film metadata and integer values. |

The material row stores the normalized quantity covered by its catalog purchase price. A roll or pack derives its conversion from that quantity. For tint film this quantity is also the roll length in millimeters. Square-millimeter area and unit costs are computed from the stored fields. The migration adds unit codes and three starter categories.

## TM2 tables

| Table | Purpose | Integrity |
| --- | --- | --- |
| purchases | Supplier purchases, opening balances and positive count adjustments | Optional supplier link, recorded receipt date, and retained reference and notes. |
| purchase_items | Measured quantity and cost by material per receipt line | Foreign keys to the receipt and material. Film lines include roll count and width. |
| inventory_lots | Individually numbered rolls and supply or equipment lots | A film line creates one lot per physical roll. Each lot snapshots original quantity and cost and bounds its remaining quantity. |
| film_remnants | Individually numbered rectangular pieces salvaged from rolls | Each row links to its originating cut. Dimensions and allocated cost remain attached when its availability changes. |
| stock_movements | Append-only stock and carrying-value ledger | References the lot, an optional remnant and any reversed movement. Triggers block edits and deletions. |
| inventory_operations | Retry keys shared by inventory, job completion and finance writes | Binds each key to one validated payload and its result. |

Receipts, balance changes and their ledger entries commit together under an immediate SQLite transaction. Once inventory references a material, its kind and stock unit are locked and its catalog row is protected by foreign keys. Catalog price edits leave lot costs unchanged.

## TM3 tables

| Table | Purpose | Integrity |
| --- | --- | --- |
| vehicle_makes | Vehicle manufacturers | Case-insensitive uniqueness for standard ASCII names. |
| vehicle_models | Named models within a make | Unique name by make. The parent make is protected while a model references it. |
| vehicle_variants | A model, inclusive year range, generation, trim, body type and installation references | Unique identity by model, years, generation, trim and body. A revision protects against stale edits. |
| vehicle_windows | Ordered measurements belonging to a single variant | Validates dimensions, quantity, allowance and VLT. A film assignment must reference a tint-film material. |

TM3 creates an empty vehicle catalog. Saving a template applies metadata and measurement updates in one transaction. Existing window rows keep their IDs, and removing a variant removes its window rows. A referenced film retains its material type until its vehicle assignments are cleared.

## TM5 tables

| Table | Purpose | Integrity |
| --- | --- | --- |
| labor_rates | Reusable hourly costs | Case-insensitive uniqueness for standard ASCII names. Referenced rates remain available to packages. |
| service_packages | Coverage, film choice, labor, equipment, overhead, and an optional price rule | Unique name, rate and film references, and a revision for editing. |
| service_windows | Window positions selected for a package | Each position appears once per package. |
| service_materials | Consumables and normalized quantities | Each supply appears once per package. Its material kind and stock unit remain fixed while referenced. |
| pricing_defaults | Shop rule, discount and minimum-profit warnings, and rounding | A singleton seeded with 0% markup, centavo rounding, and configurable thresholds. |
| service_vehicle_prices | Pricing overrides for specific vehicle variants | One override per package and vehicle. |

Package updates replace the dependent rows in the same transaction as the package revision. Live estimates read the current records. TM7 adds persisted quotation snapshots.

## TM6 tables

| Table | Purpose | Integrity |
| --- | --- | --- |
| customers | Contact details, address and notes | Required name and a revision for updates. Contact details can be shared between profiles. |
| customer_vehicles | Customer vehicle details and an optional vehicle variant link | Customer foreign key, per-customer normalized plate uniqueness, valid model year and a revision for updates. The foreign key protects a linked template. |
| customer_service_history | Past services, dates, references and notes | Customer foreign key and optional composite vehicle foreign key scoped to the same customer. Indexed by customer and date. |

TM6 starts with an empty directory. History entries are recorded explicitly as past services. Quotation records are stored separately.

## TM7 tables

| Table | Purpose | Integrity |
| --- | --- | --- |
| quotations | Customer, vehicle, offer details, revision and lifecycle | The optional vehicle belongs to the same customer. The quotation number is assigned at issue and remains fixed. |
| quotation_items | Ordered draft packages and discounts | One line per package. References protect packages and constrain discounts. |
| quotation_versions | Issued document data, totals and stock estimates | One immutable row per quotation and version. Versioned JSON stores the pricing inputs, material details and cut plans for reprints. |
| quotation_decisions | Recorded approval or decline with timestamp and reference | One immutable decision per issued version. |

Issue checks the saved draft revision and latest preview in the same transaction as the version insert. Revision preserves the original customer and previously issued versions. Approval references the exact issued version that TM8 will use for job conversion.

## TM8 tables

| Table | Purpose | Integrity |
| --- | --- | --- |
| job_orders | Installation lifecycle, approved quote reference, scheduling and shortages | One job per quotation. A composite foreign key and an approval check protect the issued version. |
| stock_reservations | Held stock and release history, with the quantity used from each hold | Lot holds cannot exceed physical stock. A remnant can have one active hold. An existing hold can only be released. |
| job_completions | Final sales and cost amounts by job | One immutable completion per job. |
| job_material_usage | Frozen physical usage and net cost by inventory movement | Unique stock movement reference and an immutable usage row. |
| job_labor | Recorded minutes and approved hourly rate by quoted service | One immutable labor row per job and service. |
| job_reversals | Timestamp and reason for a finalized correction | One immutable reversal referencing the original completion. |

Conversion, replanning and completion use immediate SQLite transactions. Stock triggers protect reservations from inventory changes, including manual movement reversals. Job completion and reversal use the inventory operation key for safe retries. Reporting can use the completion timestamp and sale amount with the linked reversal record.

## TM9 tables

| Table | Purpose | Integrity |
| --- | --- | --- |
| payments | Deposits and installments for an approved job | Job foreign key, whole centavos, business date and payment method. Receipts cannot exceed the outstanding job balance. |
| payment_refunds | Refunds linked to an original payment | The cumulative amount cannot exceed the original receipt. The refund date cannot precede the receipt. |
| expense_categories | Editable operating expense categories | Unique names and starter categories. |
| expenses | Paid operating costs and the category name at posting | Category foreign key, whole centavos, payment date and immutable original record. |
| expense_reversals | Offset for a posted expense | One immutable reversal per original expense, with its own date and reason. |

Finance writes use immediate transactions and shared retry keys. SQL guards protect posted records, payment limits and linked corrections. Cash activity reads the transaction sources together with signed amounts. Job sales remain sourced from job completions and their reversals.

## TM10 tables

| Table | Purpose | Integrity |
| --- | --- | --- |
| supplier_payments | Dated cash paid against an inventory purchase | Purchase foreign key, posted centavos and method, and net payments capped at the receipt total. |
| supplier_refunds | Dated cash returned against a supplier payment | Payment foreign key, refund date at or after payment, and cumulative refunds capped at the original payment. |

Settlement rows are immutable and share the finance retry mechanism. The existing quotation snapshot adds an optional frozen vehicle body for newly issued versions. The report API reads the source tables in one transaction. It derives historical stock value from signed stock movements and uses source job and expense reversals in their own periods.

## TM11 forecasting

The browser calculates each forecast from the current page inputs using the shared calculation package. Forecast assumptions are held in page state.

## TM12 audit and recovery

`audit_logs` records a timestamp, owner or system actor, an action, a record type, and optional primary and related identifiers. The log retains identifiers for deleted records. SQL guards block edits, deletes and replacement of existing audit entries. SQLite triggers record primary business changes in the same transaction. Validated authentication and recovery operations add their own events using the same metadata.

The audit migration sets the Tint Shop application marker. A standalone backup uses DELETE journaling and clears session rows and unused pages from the snapshot. Restore checks the migration lineage, schema marker, database integrity and foreign keys, applies any compatible pending migrations, clears sessions again and appends a restored event. The new database is published under a fresh filename. The application uses WAL, foreign-key checking, full synchronous commits and untrusted schema mode when opening the workspace database.

## TM13 cut plans

`job_cut_plans` stores a versioned export snapshot by job and reservation revision. Creation and replan write the snapshot in the same transaction as the holds. Once saved, a revision is append-only. Older jobs can generate an export from their active holds without writing a new snapshot.

Approved quotations continue to freeze the dimensions used for installation. Newly issued quotations also retain the template revision and window IDs and positions. The exported files carry film and geometry metadata. Personal records, payment data and costs remain in their respective tables.

Use foreign keys and indexes on lookup and relationship columns. Keep transaction boundaries around writes that change multiple ledgers or balances. Keep finalized records and use linked reversals. Store costs in integer centavos and measurements in millimeters or explicitly named base units. Add lot and roll cost snapshots to job usage so historical reports survive changes in purchase prices.
