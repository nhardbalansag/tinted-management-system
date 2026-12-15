# Tint Shop Management System

Tint Shop Management is a single-shop React workspace. Use **Materials** to manage tint film, consumables, reusable equipment, categories and suppliers. The catalog calculates film area and unit costs from the purchase price and quantity. Workspace records are kept in this browser.

## First run

Install Node.js 24.4 or later in the 24.x series and npm. From the checkout root, install and run the React app.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. The app opens the workspace saved for that browser profile and site address. A fresh browser can browse the starter catalogs before it has shop records.

## Use the starter catalogs

- **Vehicles → Philippine catalog** lists makes, models, body styles and approximate Philippine market years from 2014 through 2026. Filter the list and choose **Use model** to open a measurement template for the selected year. Enter the actual glass measurements before estimating a job. Create a make or model manually for imports and other vehicles outside the catalog.
- **Published sizes only** narrows the vehicle catalog to entries with sourced replacement-glass dimensions. Select the year and check the body, pane and part number. **Add these sizes to an empty template** copies the listed panes as optional. The catalog links each size to its source. Use **Display units** in the catalog or saved template preview to view millimeters, centimeters or inches. Measure the glass on the vehicle before quoting or cutting. [RAV4 supplier listing](https://szyby24.pl/en/v-2019-/27653-toyota-rav4-xa50-2019-kamerasensor--0-5907191309354) · [Innova trade listing](https://www.volza.com/p/toyota-innova/hsn-code-7007211000/export-data/)
- **Materials → Tint presets** includes automotive, architectural and marine film options. **Use preset** copies the available product fields into the material editor. Generic presets provide example visible light transmission (VLT) values. Check the roll specifications before saving. Record physically received film in Inventory.
- Choose **Anda Motors** under the source filter to find 15 window tint rolls and one clear paint protection film roll. Search by product code and choose **Use preset** to fill the listed roll dimensions. Enter your actual purchase cost and any missing specifications before saving. Clear PPF is a length-tracked consumable. [Anda Motors tint listings](https://www.andamotors.ph/index.php?g=Portal&m=Search&a=index&keyword=tint&p=1)
- **Calculator → Custom glass** estimates pre-measured panes for homes, storefronts, buildings, doors, yachts, electric carts and other installations. Choose an optional starter name and enter width, height, quantity and film for each pane.

Historical models were checked against local market archives. Listings cover model families and selected body styles. The year ranges help with lookup and can span changes in body generation and window shape. [January 2014 Philippine guide](https://www.carguide.ph/2014/01/philippine-car-price-guide-january-2014.html) · [June–July 2016 Philippine guide](https://www.carguide.ph/2016/07/the-philippine-car-price-guide-june.html) · [2025 DOE Fuel Eco Run](https://prod-cms.doe.gov.ph/documents/d/guest/official-fuel-eco-run-result-pdf)

Local manufacturer listings and launches informed recent coverage. [Toyota Philippines](https://toyota.com.ph/) · [Mitsubishi Motors Philippines](https://www.mitsubishi-motors.com.ph/price-list) · [Honda Cars Philippines](https://www.hondaphil.com/price-guide) · [Foton Philippines](https://foton.com.ph/zero-interest-deals) · [Suzuki Philippines](https://auto.suzuki.com.ph/pages/pricelist) · [Nissan X-Trail](https://www.nissan.ph/vehicles/new/x-trail.html) · [MG Philippines](https://mgmotor.com.ph/pricelist/) · [Omoda and Jaecoo Philippines](https://www.omodajaecoo.com/ph/)

Generic film presets use illustrative VLT values. Check the film supplier’s compatibility guidance for the project’s glazing, including insulated units and acrylic or polycarbonate panes. [XPEL automotive film specifications](https://www.xpel.com/product-specifications) · [LLumar architectural film](https://llumar.com/en/coverage/architectural-film/) · [3M marine window films](https://www.3m.com/3M/en_US/p/c/films-sheeting/window/i/consumer/marine/)

## Upgrade an existing workspace

The app applies pending SQLite migrations when it opens saved browser data. To bring over an original server workspace, download or create a verified SQLite backup and open **Settings → Restore from backup** in the React app. Business records carry over. Browser access follows the current browser profile.

## Track inventory

Create your materials and suppliers in **Materials**, then open **Inventory** and select **Record stock receipt**. Choose a supplier purchase, opening balance, or count increase. Enter the actual cost for each line and the dimensions per film roll. The catalog supplies starting dimensions and quantities.

Open **Lots & rolls** to record usage, damage, wastage, returns or count decreases. A film-use movement can save one measured remnant. Use **Movements** to review the ledger and reverse a correction. Stock and dashboard alerts use the thresholds saved in Materials.

## Save vehicle measurements

In **Vehicles**, choose a model from **Philippine catalog** or create your own make and model. Open a template for the relevant body type and year. Enter window sizes in centimeters, the allowance in millimeters per edge, and the quantity of matching panes. Mark optional windows and attach a tint film or a VLT when useful. Add installation notes and an HTTPS link to a reference image if available.

## Document pre-installation condition

Open **Inspection checklists** before starting an installation. Choose a car, e-bike, house or office, then add or rename checks to match the property. The car preset includes window movement, exterior lights, dashboard indicators and displays, A/C cooling and fan speeds. For each operation, mark **Working**, **Issue found**, or **Not tested / N/A**. Record any existing damage or issues, including their location and a photo reference when available. Use **Preview** to review the sheet, then **Print** or **Download PDF**. The property owner or authorized representative and the installer sign the printed copy. The checklist stays on the current page while you prepare it.

## Estimate film and consumables

Open **Calculator** and choose **Vehicle template**, **Custom glass**, or **Actual usage**. Template mode starts with the saved required windows selected and lets you include optional windows or change film. Custom glass accepts pane sizes in centimeters and cutting allowance in millimeters per edge. Measure a rectangular film blank for curved or irregular panes. Enable 90° rotation for pieces whose film direction permits it.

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

Open **Settings → Audit history** to review changes by record type. Log entries contain the actor, action, time and record identifiers.

Use **Settings → Download database backup** to save a portable copy. The file contains private customer and financial records. **Restore from backup** validates a Tint Shop SQLite file before replacing the records in the current browser. Export a copy of your current records before restoring a different workspace. The same backup can be restored on another browser or device.

## Export film layouts and vehicle patterns

Open an active job's **Film cut plan** to review the approved patterns against its reserved rolls and remnants. Once every film piece fits, download the complete JSON plan and an SVG for each sheet. The SVG shows rectangular film blanks in millimetres. Verify final window contours before cutting.

In **Vehicles**, open a measurement template and choose **Download vehicle pattern JSON** to export its revision and window metadata. Run `npm run cnc:validate -- "path/to/export.json"` to check either JSON file offline. [AutoTint handoff contract](docs/AUTOTINT_HANDOFF.md)

## Deploy the React app

Vercel builds from the repository root with `npm run build` and serves `apps/web/dist`. Workspace operations and SQLite run in the browser. Vercel serves static assets. The legacy server commands remain available for exporting original databases and running regression checks. [Deployment and recovery guide](docs/DEPLOYMENT.md)

## Verify and run the built app

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

Open the URL printed by `npm start` to verify the static production build. The preview origin has its own browser workspace.

See [the development plan](DEVELOPMENT_PLAN.md), [verification results](PROGRESS.md) and the [architecture](docs/ARCHITECTURE.md).
