# Database design

## TM0 tables

| Table | Purpose | Integrity |
| --- | --- | --- |
| users | Owner identity, email, versioned password hash and creation instant | One owner, enforced by a singleton primary key. Unique normalized email. |
| sessions | Server-side session token digest, owner ID and expiry | Foreign key with cascade delete, an expiry index and primary key on the token digest. |
| settings | Business defaults | Singleton primary key. The baseline inserts PHP and Asia/Manila. |

Drizzle schema lives in apps/api/src/database/schema.ts and generated SQL and metadata live in apps/api/drizzle. Run migrations before starting the server or the owner setup command. Each SQLite connection enables foreign keys and a bounded busy timeout. File databases use WAL. Store instants as Unix epoch milliseconds and keep the database, WAL and SHM files together. Store the live database in a local directory outside cloud synchronization when working from a synced checkout.

## Future data domains

- TM1–TM2 add materials, categories, units, conversions, suppliers, purchases, purchase items, lots, film rolls, remnants and stock movements.
- TM3–TM6 add makes, models, variants, windows, service packages, BOM items, labor and pricing rules, customers and customer vehicles.
- TM7–TM8 add quotations, versioned items and materials, jobs, reservations, usage and labor. Unique relations protect quote-to-job conversion and job completion.
- TM9–TM13 add payments, refunds, expenses, auditing and cutting plans. Reporting reads source ledgers and resolved snapshots.

Use foreign keys and indexes on lookup and relationship columns. Keep transaction boundaries around writes that change multiple ledgers or balances. Keep finalized records and use linked reversals. Store costs in integer centavos and measurements in millimeters or explicitly named base units. Add lot and roll cost snapshots to job usage so historical reports survive changes in purchase prices.
