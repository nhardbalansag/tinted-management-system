# Business rules

The initial workspace represents one shop and one owner. PHP is the currency and Asia/Manila is the business timezone. Use integer centavos for stored money and keep rational precision until the rounding boundary. Round half away from zero at the centavo. Store lengths as whole millimeters, liquids in milliliters and pieces as counts. Define any other product-specific unit conversion in TM1.

Material purchases increase inventory. Incoming and outgoing cash follow actual payment dates. Completed installations recognize sales and their actual direct costs. A quotation can estimate materials without changing stock. Approved jobs reserve stock and completion records actual use, releases remaining reservations and writes a cost snapshot.

Draft quotes use current prices and requirements. Issued versions preserve prices, costs and calculation inputs. A customer quotation includes customer-facing prices, coverage, terms and warranty. The owner version includes internal costs, supplier and profit information.

Markup divides profit by cost. Margin divides profit by selling price. Discounts affect the final price and resulting margin. Forecasts use explicit sales volume, average selling price, direct variable cost and fixed expenses.

Owner inputs to confirm before relevant phases include actual vehicle measurements, allowances, film orientation, remnant thresholds, material prices and supplier terms, labor, overhead, warranty, taxation, rounding of selling prices, discounts and when deposits are accepted.
