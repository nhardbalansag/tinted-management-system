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

## Future data domains

- TM2 adds purchases, purchase items, lots, individual film rolls, remnants and stock movements.
- TM3–TM6 add makes, models, variants, windows, service packages, BOM items, labor and pricing rules, customers and customer vehicles.
- TM7–TM8 add quotations, versioned items and materials, jobs, reservations, usage and labor. Unique relations protect quote-to-job conversion and job completion.
- TM9–TM13 add payments, refunds, expenses, auditing and cutting plans. Reporting reads source ledgers and resolved snapshots.

Use foreign keys and indexes on lookup and relationship columns. Keep transaction boundaries around writes that change multiple ledgers or balances. Keep finalized records and use linked reversals. Store costs in integer centavos and measurements in millimeters or explicitly named base units. Add lot and roll cost snapshots to job usage so historical reports survive changes in purchase prices.
