# Business rules

The initial workspace represents one shop and one owner. PHP is the currency and Asia/Manila is the business timezone. Use integer centavos for stored money and keep rational precision until the rounding boundary. Round half away from zero at the centavo. Store lengths as whole millimeters, liquids in milliliters and pieces as counts. TM1 uses meters and liters as display units for millimeter and milliliter quantities. Pieces require whole counts.

Catalog purchase cost is the total for the entered quantity. For a roll of tape or a pack of blades, enter the total length or piece count covered by that cost. Tint film uses one roll, with width and length entered in meters and normalized to millimeters. Visible light transmission accepts two decimal places in percent. Reusable equipment is counted in pieces and identified separately from supplies. A missing low-stock threshold means no threshold is configured.

Unit cost divides the purchase amount by the measured quantity and rounds once per displayed unit. Film area is roll width multiplied by roll length. A ₱9,000 roll measuring 1.52 m by 30 m yields 45.60 m², ₱300.00 per linear meter and ₱197.37 per square meter. These figures are catalog estimates. Actual inventory uses the quantities and costs captured at receipt.

Each receipt records the actual invoice or estimated opening cost. A film receipt creates an individually numbered lot for every physical roll. Positive counts are recorded as a new receipt with a reason and cost. A count decrease, supplier return, damage, wastage or consumption reduces the selected lot. Reusing equipment leaves its stock count intact.

Each lot’s carrying value is the original price multiplied by the remaining share of its original quantity. Centavo allocation uses cumulative boundaries to make roll allocations and partial reductions reconcile. A used section of film can yield one reusable rectangular remnant sized within the removed section. Its area determines the share of the removed cost it retains. Remnants are counted and valued separately from the remaining linear roll length. Each remnant is used or removed as a whole piece.

Low stock means on-hand lot quantity is at or below its configured threshold. A reversal appends entries for the latest unreversed movement on the selected stock item. When reversing a cut, restore any previously used or removed remnant from that cut first. Opening stock and purchases establish inventory values. Job usage and recorded cash have their own records.

Material purchases increase inventory. Incoming and outgoing cash follow actual payment dates. Completed installations recognize sales and their actual direct costs. A quotation can estimate materials without changing stock. Approved jobs reserve stock and completion records actual use, releases remaining reservations and writes a cost snapshot.

A vehicle variant can describe one model year or an inclusive range. Window dimensions are entered in centimeters to one decimal place and stored in whole millimeters. Measurements are shop-entered and can include custom windows. Quantity counts matching panes. Cut allowance is stored in millimeters per edge, separately from the measured width and height. Optional windows stay marked for later selection. A window can use a tint film with its own saved VLT. Selecting a film fills an empty VLT field from the material catalog.

Templates support installation notes and an optional HTTPS image link. Verify dimensions against the actual vehicle before cutting.

The calculator totals measured glass area before adding cutting allowances. Padded dimensions add the allowance to both sides of each axis. The catalog estimate multiplies padded area by the selected waste rate and prices it from the catalog roll’s cost and area. The stock plan packs rectangular cuts using purchased roll dimensions and applies the waste percentage as an extra length buffer per roll, rounded up to a millimeter.

Each piece keeps its measured orientation unless rotation is enabled. The shelf layout tries available remnants of the assigned film first when enabled, then minimizes added roll length at each placement. It identifies shelf gaps that meet both minimum offcut edges. The layout is a packing estimate. Review the physical film direction and stock before cutting.

Roll draw uses the difference in the lot’s carrying value before and after the estimated length. A selected remnant uses its full carrying value. Consumables draw from the oldest available receipt first, with the lot number breaking ties. A plan with an unplaced piece or a supply shortage has an incomplete stock cost. Calculations leave the stock ledger intact.

Draft quotations use current package prices, measurements, costs and stock. Each package appears once per quotation, with a percentage or fixed discount. The draft adds rounded package prices and discounts to calculate the total payable in PHP. Enter the shop's terms, warranty and validity before issuing.

The estimate draws each package against the stock left after the earlier packages, in the order shown. This is an estimate for the quotation. Inventory balances and reservations are unaffected. Issue recalculates the draft and asks the owner to review it again if pricing, stock or requirements changed since preview.

Issued versions freeze the customer and vehicle label, service scope, pricing inputs, costs, material details, and stock plan. The customer PDF uses the offer fields and public totals. The owner PDF includes internal costs, profit, supplier names and film cut dimensions. The same quotation number is retained across revisions, and each PDF identifies its version.

Validity is inclusive in Asia/Manila. An owner can record acceptance of the latest issued, unexpired version. The approval freezes the quotation for later job-order conversion. A decline remains in the history when the quotation is revised.

Service pricing uses current catalog replacement costs for film and consumables. Stock-based material cost is shown separately when the planned stock can cover the package. Labor costs use the chosen hourly rate and minutes. Fixed overhead uses the entered amount. Percentage overhead applies to direct costs including film, supplies, labor, equipment, and additional costs.

Pricing uses the exact vehicle override first, then the package rule, then the shop default. Markup multiplies cost by one plus the markup percentage. Target margin divides cost by one minus the margin percentage. Fixed profit adds the target pesos. Manual pricing uses the entered price. Round the list price to the configured increment, then apply the percentage or fixed discount. The discount limit triggers a warning. A fixed discount larger than the list price is rejected.

Profit is the discounted selling price less the service cost. Actual markup divides that profit by cost. Actual margin divides it by the discounted selling price. A zero denominator yields an undefined percentage. The preview warns below cost and below the configured minimum profit.

One job order references the approved version of a quotation. Conversion uses the issued service measurements, waste and supply quantities with the currently unreserved stock. Conversion and replanning can hold part of the requirement when stock is short. Reservations block competing use while those quantities stay in the physical inventory valuation.

Completion consumes the actual quantities recorded against individual lots, rolls or whole remnants. Each roll can return a reusable offcut with a proportional carrying value. Net material cost is the ledger value removed after offcut credit. Actual labor uses recorded minutes and the approved hourly rates. Equipment, overhead and additional costs retain the approved amounts.

Completion and release of reservations commit in one transaction. Cancellation releases holds before completion. A successful whole-job reversal restores eligible stock through linked inventory movements and retains the original cost and sale snapshot for audit. Cash remains linked to the job after its status changes.

A payment records money received for a job on its actual business date in Asia/Manila. Deposits can be recorded once a job exists. A completed job accepts a late-entered deposit dated on or before completion. Deposits and installments reduce the approved balance without changing the job sale. The balance is the approved total less receipts plus refunds. Cancellation and reversal set the amount due from the customer to zero and show any net receipt as a refund due.

A refund references one original payment. The cumulative amount can reach the original receipt, and each refund date must be on or after its receipt date. To correct a posted payment, record the linked refund or correction before entering the replacement.

Record paid operating expenses separately from material inventory purchases and job costs. Each expense keeps the category name in effect when it was posted. An expense reversal creates one opposite entry using the original amount and payment method, with a date and reason. Recorded cash activity sums customer receipts and supplier refunds less customer refunds, supplier payments and operating expenses, plus expense reversals. Job sales and inventory value are tracked separately.

Record supplier payments against purchase receipts by the date money moved. Net payments can reach the original purchase total. Each supplier refund links to its original payment and follows the same date and amount limits as a customer refund.

Reports use inclusive Asia/Manila business dates. A job sale and its actual direct material and labor costs post when the job is completed. A reversal offsets all three in its own period. Gross profit is sales after direct costs. Net operating profit then deducts paid operating expenses after reversals and recorded stock damage and wastage. Job profitability includes the frozen equipment, overhead and additional allocations. Keep those allocations separate from operating expenses in the operating statement.

Closing stock value uses signed stock movements through the end date and includes reusable remnants. Material usage deducts the value of offcuts saved. Purchase, usage and loss activity use the stock posting date. Receivables include previously completed jobs and customer settlements through the end date. Quotation conversion counts each first issue in the selected range and uses the latest issued version and decision as of the end date.

Service profitability allocates actual material cost using quoted material cost, then selling price, then equal shares. Film profitability uses measured consumption after offcut credits. It allocates job sales and other costs by each film's net cost, with equal shares when all film costs are zero. Vehicle body groupings use issued snapshots where available.

Forecast contribution per vehicle is the average selling price less average variable cost. Monthly operating profit is contribution times projected vehicles, less monthly fixed expenses. Break-even and target vehicle counts use the smallest whole number that covers fixed expenses and the selected profit target. When the required contribution is positive and contribution per vehicle is zero or negative, the corresponding count is unreachable.

The first month uses the entered vehicle count. Later months compound the monthly change from that starting count and round each resulting count to the nearest whole vehicle, with half rounded up. The annual totals sum all 12 monthly results. Prices, variable costs per vehicle and fixed monthly expenses are constant. Forecasts use entered assumptions and exclude tax and unentered expenses.

A customer profile requires a name. Contact details, address and notes are optional, and profiles can share a name, email or phone. A customer vehicle requires a make and model. Its plate is optional and is stored in uppercase without spaces or hyphens. A nonblank plate identifies one vehicle per customer. A vehicle can link a saved measurement template, and an entered model year must fit the template's year range when saving that vehicle.

Record past services by business date in Asia/Manila. A dated entry can reference a previously issued document and a vehicle registered to the same customer. These entries are a service record. Later phases manage prices, approvals, stock and payments using their own transactions.

Owner inputs to confirm before relevant phases include actual vehicle measurements, allowances, film orientation, remnant thresholds, material prices and supplier terms, labor, overhead, warranty, taxation, rounding of selling prices, discounts and any shop-specific deposit terms.
