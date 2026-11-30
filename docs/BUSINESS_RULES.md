# Business rules

The initial workspace represents one shop and one owner. PHP is the currency and Asia/Manila is the business timezone. Use integer centavos for stored money and keep rational precision until the rounding boundary. Round half away from zero at the centavo. Store lengths as whole millimeters, liquids in milliliters and pieces as counts. TM1 uses meters and liters as display units for millimeter and milliliter quantities. Pieces require whole counts.

Catalog purchase cost is the total for the entered quantity. For a roll of tape or a pack of blades, enter the total length or piece count covered by that cost. Tint film uses one roll, with width and length entered in meters and normalized to millimeters. Visible light transmission accepts two decimal places in percent. Reusable equipment is counted in pieces and identified separately from supplies. A missing low-stock threshold means no threshold is configured.

Unit cost divides the purchase amount by the measured quantity and rounds once per displayed unit. Film area is roll width multiplied by roll length. A ₱9,000 roll measuring 1.52 m by 30 m yields 45.60 m², ₱300.00 per linear meter and ₱197.37 per square meter. These figures are catalog estimates. TM2 will track purchase-specific costs, stock and usage.

Material purchases increase inventory. Incoming and outgoing cash follow actual payment dates. Completed installations recognize sales and their actual direct costs. A quotation can estimate materials without changing stock. Approved jobs reserve stock and completion records actual use, releases remaining reservations and writes a cost snapshot.

Draft quotes use current prices and requirements. Issued versions preserve prices, costs and calculation inputs. A customer quotation includes customer-facing prices, coverage, terms and warranty. The owner version includes internal costs, supplier and profit information.

Markup divides profit by cost. Margin divides profit by selling price. Discounts affect the final price and resulting margin. Forecasts use explicit sales volume, average selling price, direct variable cost and fixed expenses.

Owner inputs to confirm before relevant phases include actual vehicle measurements, allowances, film orientation, remnant thresholds, material prices and supplier terms, labor, overhead, warranty, taxation, rounding of selling prices, discounts and when deposits are accepted.
