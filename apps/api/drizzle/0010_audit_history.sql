CREATE TABLE `audit_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`occurred_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` integer,
	`related_id` integer,
	CONSTRAINT "audit_actor_check" CHECK("audit_logs"."actor" in ('owner', 'system')),
	CONSTRAINT "audit_action_check" CHECK("audit_logs"."action" in ('created', 'updated', 'deleted', 'issued', 'revised', 'approved', 'declined', 'converted', 'scheduled', 'replanned', 'started', 'completed', 'cancelled', 'reversed', 'posted', 'used', 'returned', 'damaged', 'waste', 'countDecrease', 'refunded', 'signedIn', 'signInRejected', 'signedOut', 'passwordReset', 'backupCreated', 'restored')),
	CONSTRAINT "audit_entity_check" CHECK("audit_logs"."entity" in ('owner', 'backup', 'material', 'materialCategory', 'supplier', 'vehicleMake', 'vehicleModel', 'vehicleTemplate', 'servicePackage', 'laborRate', 'pricingDefaults', 'customer', 'customerVehicle', 'customerHistory', 'quotation', 'job', 'stockReceipt', 'stockMovement', 'payment', 'supplierPayment', 'expenseCategory', 'expense')),
	CONSTRAINT "audit_values_check" CHECK(
    typeof("audit_logs"."occurred_at") = 'integer' and "audit_logs"."occurred_at" > 0
    and ("audit_logs"."entity_id" is null or (typeof("audit_logs"."entity_id") = 'integer' and "audit_logs"."entity_id" > 0))
    and ("audit_logs"."related_id" is null or (typeof("audit_logs"."related_id") = 'integer' and "audit_logs"."related_id" > 0)))
);
--> statement-breakpoint
CREATE INDEX `audit_entity_idx` ON `audit_logs` (`entity`,`id`);
--> statement-breakpoint
PRAGMA application_id = 1414090324;
--> statement-breakpoint
CREATE TRIGGER audit_logs_no_update BEFORE UPDATE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'Audit records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER audit_logs_no_delete BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'Audit records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER audit_logs_no_replace BEFORE INSERT ON audit_logs
WHEN EXISTS (SELECT 1 FROM audit_logs WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'Audit records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER audit_material_categories_insert AFTER INSERT ON material_categories
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'materialCategory', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_material_categories_update AFTER UPDATE ON material_categories
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'materialCategory', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_material_categories_delete AFTER DELETE ON material_categories
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'deleted', 'materialCategory', OLD.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_suppliers_insert AFTER INSERT ON suppliers
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'supplier', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_suppliers_update AFTER UPDATE ON suppliers
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'supplier', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_suppliers_delete AFTER DELETE ON suppliers
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'deleted', 'supplier', OLD.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_materials_insert AFTER INSERT ON materials
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'material', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_materials_update AFTER UPDATE ON materials
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'material', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_materials_delete AFTER DELETE ON materials
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'deleted', 'material', OLD.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_vehicle_makes_insert AFTER INSERT ON vehicle_makes
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'vehicleMake', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_vehicle_makes_update AFTER UPDATE ON vehicle_makes
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'vehicleMake', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_vehicle_makes_delete AFTER DELETE ON vehicle_makes
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'deleted', 'vehicleMake', OLD.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_vehicle_models_insert AFTER INSERT ON vehicle_models
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'vehicleModel', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_vehicle_models_update AFTER UPDATE ON vehicle_models
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'vehicleModel', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_vehicle_models_delete AFTER DELETE ON vehicle_models
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'deleted', 'vehicleModel', OLD.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_vehicle_variants_insert AFTER INSERT ON vehicle_variants
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'vehicleTemplate', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_vehicle_variants_update AFTER UPDATE ON vehicle_variants
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'vehicleTemplate', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_vehicle_variants_delete AFTER DELETE ON vehicle_variants
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'deleted', 'vehicleTemplate', OLD.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_service_packages_insert AFTER INSERT ON service_packages
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'servicePackage', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_service_packages_update AFTER UPDATE ON service_packages
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'servicePackage', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_service_packages_delete AFTER DELETE ON service_packages
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'deleted', 'servicePackage', OLD.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_labor_rates_insert AFTER INSERT ON labor_rates
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'laborRate', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_labor_rates_update AFTER UPDATE ON labor_rates
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'laborRate', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_labor_rates_delete AFTER DELETE ON labor_rates
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'deleted', 'laborRate', OLD.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_customers_insert AFTER INSERT ON customers
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'customer', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_customers_update AFTER UPDATE ON customers
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'customer', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_customers_delete AFTER DELETE ON customers
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'deleted', 'customer', OLD.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_customer_vehicles_insert AFTER INSERT ON customer_vehicles
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'customerVehicle', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_customer_vehicles_update AFTER UPDATE ON customer_vehicles
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'customerVehicle', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_customer_vehicles_delete AFTER DELETE ON customer_vehicles
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'deleted', 'customerVehicle', OLD.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_expense_categories_insert AFTER INSERT ON expense_categories
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'expenseCategory', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_expense_categories_update AFTER UPDATE ON expense_categories
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'expenseCategory', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_expense_categories_delete AFTER DELETE ON expense_categories
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'deleted', 'expenseCategory', OLD.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_users_insert AFTER INSERT ON users
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('system', 'created', 'owner', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_users_password AFTER UPDATE OF password_hash ON users
WHEN NEW.password_hash IS NOT OLD.password_hash
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('system', 'passwordReset', 'owner', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_pricing_defaults_update AFTER UPDATE ON pricing_defaults
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'updated', 'pricingDefaults', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_customer_service_history_insert AFTER INSERT ON customer_service_history
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'customerHistory', NEW.id, NEW.customer_id);
END;
--> statement-breakpoint
CREATE TRIGGER audit_purchases_insert AFTER INSERT ON purchases
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'posted', 'stockReceipt', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_stock_movements_insert AFTER INSERT ON stock_movements
WHEN NEW.kind IN ('used','returned','damaged','waste','countDecrease','reversal')
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', CASE WHEN NEW.kind = 'reversal' THEN 'reversed' ELSE NEW.kind END, 'stockMovement', NEW.id, NEW.reversal_of_id);
END;
--> statement-breakpoint
CREATE TRIGGER audit_quotations_insert AFTER INSERT ON quotations
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'created', 'quotation', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_quotations_update AFTER UPDATE ON quotations
WHEN NEW.status = 'draft'
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', CASE WHEN OLD.status = 'draft' THEN 'updated' ELSE 'revised' END, 'quotation', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_quotation_versions_insert AFTER INSERT ON quotation_versions
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'issued', 'quotation', NEW.quotation_id, NEW.version);
END;
--> statement-breakpoint
CREATE TRIGGER audit_quotation_decisions_insert AFTER INSERT ON quotation_decisions
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', NEW.outcome, 'quotation', NEW.quotation_id, NEW.version);
END;
--> statement-breakpoint
CREATE TRIGGER audit_job_orders_insert AFTER INSERT ON job_orders
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'converted', 'job', NEW.id, NEW.quotation_id);
END;
--> statement-breakpoint
CREATE TRIGGER audit_job_orders_status AFTER UPDATE OF status ON job_orders
WHEN OLD.status IS NOT NEW.status AND NEW.status IN ('inProgress','completed','cancelled','reversed')
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', CASE NEW.status WHEN 'inProgress' THEN 'started' WHEN 'completed' THEN 'completed' WHEN 'cancelled' THEN 'cancelled' ELSE 'reversed' END, 'job', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_payments_insert AFTER INSERT ON payments
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'posted', 'payment', NEW.id, NEW.job_id);
END;
--> statement-breakpoint
CREATE TRIGGER audit_payment_refunds_insert AFTER INSERT ON payment_refunds
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'refunded', 'payment', NEW.payment_id, NEW.id);
END;
--> statement-breakpoint
CREATE TRIGGER audit_supplier_payments_insert AFTER INSERT ON supplier_payments
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'posted', 'supplierPayment', NEW.id, NEW.purchase_id);
END;
--> statement-breakpoint
CREATE TRIGGER audit_supplier_refunds_insert AFTER INSERT ON supplier_refunds
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'refunded', 'supplierPayment', NEW.payment_id, NEW.id);
END;
--> statement-breakpoint
CREATE TRIGGER audit_expenses_insert AFTER INSERT ON expenses
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'posted', 'expense', NEW.id, NULL);
END;
--> statement-breakpoint
CREATE TRIGGER audit_expense_reversals_insert AFTER INSERT ON expense_reversals
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, related_id)
  VALUES ('owner', 'reversed', 'expense', NEW.expense_id, NULL);
END;
