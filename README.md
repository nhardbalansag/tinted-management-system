# Tint Shop Management System

Tint Shop Management is a local, single-shop owner workspace. Use **Materials** to manage tint film, consumables, reusable equipment, categories and suppliers. The catalog calculates film area and unit costs from the purchase price and quantity.

## First run

Install Node.js 24.4 or later in the 24.x series and npm. From the checkout root, run the following commands. The owner setup prompts for an email and a password of 12–128 characters and asks for confirmation. Run it in an interactive terminal.

```sh
npm ci
npm run db:migrate
npm run owner:create
npm run dev
```

Open [the development workspace](http://127.0.0.1:5173) and sign in with the credentials you created. The Express API listens on port 3001. Its [health endpoint](http://127.0.0.1:3001/api/health) returns HTTP 200 when SQLite and the workspace defaults are available.

## Upgrade an existing workspace

Run `npm run db:migrate` from the checkout root after pulling an update. Existing owner accounts and business settings carry over. Restart the development servers after the migration, or run `npm run build` and `npm start` for the built app.

## Track inventory

Create your materials and suppliers in **Materials**, then open **Inventory** and select **Record stock receipt**. Choose a supplier purchase, opening balance, or count increase. Enter the actual cost for each line and the dimensions per film roll. The catalog supplies starting dimensions and quantities.

Open **Lots & rolls** to record usage, damage, wastage, returns or count decreases. A film-use movement can save one measured remnant. Use **Movements** to review the ledger and reverse a correction. Stock and dashboard alerts use the thresholds saved in Materials.

## Save vehicle measurements

In **Vehicles**, create a make and model, then add a template for the relevant body type and model years. Enter window sizes in centimeters, the allowance in millimeters per edge, and the quantity of matching panes. Mark optional windows and attach a tint film or a VLT when useful. Add installation notes and an HTTPS link to a reference image if available.

## Estimate film and consumables

Open **Calculator** and choose **Vehicle template**, **Custom measurements**, or **Actual usage**. Template mode starts with the saved required windows selected and lets you include optional windows or change film. Custom mode accepts window sizes in centimeters and cutting allowance in millimeters per edge. Enable 90° rotation for pieces whose film direction permits it.

Review the catalog area estimate and the stock plan separately. Expand a roll or remnant to see its cut layout, stock draw and offcuts. The defaults are a 10% waste buffer and a 100 mm minimum on both offcut edges. Change either value in **Cutting options**. Actual usage prices measured roll length or whole remnants against available stock. Use **Inventory** to record stock movements.

## Build and price service packages

Open **Services**, create an hourly **Labor rate**, and set **Pricing defaults**. Add a package with the window coverage, consumables, labor minutes, equipment allocation, and overhead you use. Select a vehicle in the **Live pricing preview** and enter a discount to see the selling price and remaining profit. The package can override the shop rule, with a further override for a specific saved vehicle.

The preview uses current catalog material costs. Inventory availability appears alongside the price calculation. The migration adds an empty service catalog and a base rule of 0% markup. Enter your shop’s pricing and warning thresholds before quoting from a package.

## Manage customers

In **Customers**, add a profile and any available contact details. Search the directory by customer name, phone, email, vehicle make and model, or plate. Open a profile to edit its contact details or add vehicles. Enter the vehicle details directly or choose an existing measurement template.

Use **Record past service** on the profile to log a completed installation or inspection. Enter the date and service performed, and add the vehicle, reference number and notes when available. The history shows the most recent records first and can be filtered by vehicle. Use **Quotations** to prepare and issue offers for the customer.

## Issue quotations

In **Quotations**, choose a customer, select the customer's vehicle or a measurement template, and add the service packages. Enter any percentage or fixed discount for each service. The pricing preview uses current package costs and shows whether the services can share the available stock.

Save the draft, review the latest estimate, and choose **Issue quotation** once the shop name, validity, terms and warranty are set. Use **Download customer PDF** to share the offer or **Download owner PDF** to review internal costs, supplier details and cut requirements. Open **Issued versions** to retrieve a previous version.

Use **Revise quotation** when the offer changes or expires. To record an approval received outside the app, choose **Record approval** on the current issued version and add a reference if available. Approval locks that version for later job-order conversion.

## Run a job order

Open an approved quotation and choose **Create job order**. The job holds available rolls, remnants and supply lots for the approved scope. Review any shortages and choose **Replan reservations** after receiving stock. Use **Inventory → Reservations** to review held and released quantities across jobs.

Set the installation date and choose **Start installation**. To finish, choose **Complete job order** and enter measured stock quantities and labor minutes. Remove unused stock lines and enter offcut dimensions if you saved a reusable piece. Completion posts stock movements, releases holds and records the sale and cost. Equipment, overhead and additional costs use the approved quotation allocations.

Use **Cancel job order** to release an open job’s reservations. Use **Reverse completion** for a finalized correction when the original stock movements are eligible for reversal. The job retains its original costs and linked movement history. Use **Open payments** to see money received or refundable.

## Record payments and expenses

Open a job’s **Payments** page from the job or choose it under **Finances → Job balances**. Record the deposit or installment with its receipt date, payment method and reference. The account shows the approved total, receipts, refunds and the remaining balance. Use **Record refund** on the original payment to record a partial or full refund. Cancelled and reversed jobs show any net amount still held as a refund due.

In **Finances → Expenses**, record paid operating costs. Add or rename categories under **Categories**. Use **Reverse** on a posted expense and enter its correction date and reason. **Cash activity** shows customer and supplier transactions, operating expenses and reversals within the chosen dates.

Open **Inventory → Receipts → Supplier payments** to record each amount actually paid or refunded for a stock purchase. Use the supplier transaction date, method and reference. A stock receipt records inventory, and its supplier settlements record cash movement.

## Review financial reports

Open **Reports**, set the inclusive business date range and choose daily, weekly, monthly or annual sales grouping. The overview shows profit and loss, sales and direct costs, and recorded cash flow. Use **Profitability** for service, vehicle and film performance. Use **Inventory**, **Expenses**, **Receivables**, and **Quotations** to inspect their underlying totals.

Sales and actual material and labor costs follow completed jobs and dated reversals. Enter paid operating expenses separately from costs already posted on jobs. Inventory value and completed-job receivables are snapshots through the selected end date. The dashboard shows month-to-date performance and current stock alerts.

## Forecast profit and break-even

Open **Forecast** from the sidebar or **Financial reports**. Enter monthly fixed expenses, average selling price and variable cost per vehicle, target monthly operating profit, and the first month's vehicle count. Use a monthly volume change to model growth or decline. Load the labeled example to try the calculation.

The simulator updates the first-month and annual totals, minimum vehicle counts, profit chart and monthly detail as you edit the inputs. Prices and costs stay constant in the projection. Assumptions stay in the open page and projections exclude tax and any expenses you leave out.

## Review audit history and recover the workspace

Open **Settings → Audit history** to review account and shop activity by record type. History begins when the audit migration is applied. Log entries contain the actor, action, time and record identifiers.

Use **Settings → Download database backup** and confirm the current owner password. Run `npm run db:backup` to write a timestamped file under `backups/`. The command also accepts a destination path.

```sh
npm run db:backup -- "backups/shop.sqlite"
npm run db:restore -- "backups/shop.sqlite" "path/to/recovered.sqlite"
```

These snapshots contain customer records, financial records and the owner password hash. Keep them in private, encrypted storage. Use a local filesystem with hard-link support for command-line destinations. Restore requires a new destination filename and a Tint Shop snapshot from TM12 or later. The command validates and publishes the recovered file before reporting success.

Set `DATABASE_PATH` to the recovered file. Use a separate `PORT` and matching `PUBLIC_ORIGIN` to verify owner sign-in, inventory, jobs and balances in an isolated instance. Then stop the regular instance and configure it to use the recovered path. Restore requires a fresh sign-in with the password from the backup. To reset that password, point `DATABASE_PATH` at the intended database and run `npm run owner:reset-password` in an interactive terminal. The reset revokes every existing session.

## Export film layouts and vehicle patterns

Open an active job's **Film cut plan** to review the approved patterns against its reserved rolls and remnants. Once every film piece fits, download the complete JSON plan and an SVG for each sheet. The SVG shows rectangular film blanks in millimetres. Verify final window contours before cutting.

In **Vehicles**, open a measurement template and choose **Download vehicle pattern JSON** to export its revision and window metadata. Run `npm run cnc:validate -- "path/to/export.json"` to check either JSON file offline. [AutoTint handoff contract](docs/AUTOTINT_HANDOFF.md)

## Local configuration

Default configuration requires no environment file. For overrides, copy `.env.example` to `.env` at the root before starting the commands.

| Variable | Default | Purpose |
| --- | --- | --- |
| HOST | 127.0.0.1 | Express listen address |
| PORT | 3001 | Express listen port and Vite proxy target |
| DEV_WEB_ORIGIN | http://127.0.0.1:5173 | Canonical browser origin and listen address in Vite development |
| PUBLIC_ORIGIN | http://127.0.0.1:3001 | Canonical browser origin for the built app. An HTTPS origin enables Secure cookies. Update it if you copy the example and change PORT. |
| DATABASE_PATH | OS local data directory, under Tint Shop/tint.sqlite | Absolute path or path relative to the checkout root. The default uses LOCALAPPDATA on Windows and XDG_DATA_HOME or ~/.local/share on other platforms. |

Use the configured browser origin exactly, since the API checks it for sign-in and sign-out. Keep the database in a local directory outside cloud synchronization. Migration files are committed and safe to reapply in sequence. When you change the schema, run `npm run db:generate`, review the generated migration and run `npm run db:migrate`.

## Stage a production release

Build from a clean checkout, then use `npm run release:stage -- "path/to/new-release-folder"`. The staged workspace supports the compiled server, database migration, owner setup, backup, restore and cut-plan validation. Follow the setup and upgrade sequence in the operations guide. [Deployment and recovery guide](docs/DEPLOYMENT.md)

## Verify and run the built app

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

Stop the development servers before running `npm start` on the same port. The [built workspace](http://127.0.0.1:3001) uses the same SQLite configuration and serves the browser app and API from Express.

See [the development plan](DEVELOPMENT_PLAN.md), [verification results](PROGRESS.md) and the [architecture](docs/ARCHITECTURE.md).
