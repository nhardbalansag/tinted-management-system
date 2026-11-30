CREATE TABLE `job_completions` (
	`job_id` integer PRIMARY KEY NOT NULL,
	`completed_at` integer NOT NULL,
	`sales_centavos` integer NOT NULL,
	`material_centavos` integer NOT NULL,
	`labor_centavos` integer NOT NULL,
	`total_centavos` integer NOT NULL,
	`costs` text NOT NULL,
	`note` text NOT NULL,
	FOREIGN KEY (`job_id`) REFERENCES `job_orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `job_labor` (
	`job_id` integer NOT NULL,
	`service_id` integer NOT NULL,
	`details` text NOT NULL,
	PRIMARY KEY(`job_id`, `service_id`),
	FOREIGN KEY (`job_id`) REFERENCES `job_completions`(`job_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `job_material_usage` (
	`movement_id` integer PRIMARY KEY NOT NULL,
	`job_id` integer NOT NULL,
	`details` text NOT NULL,
	FOREIGN KEY (`movement_id`) REFERENCES `stock_movements`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`job_id`) REFERENCES `job_completions`(`job_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `job_material_job_idx` ON `job_material_usage` (`job_id`,`movement_id`);--> statement-breakpoint
CREATE TABLE `job_orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`quotation_id` integer NOT NULL,
	`quotation_version` integer NOT NULL,
	`quotation_number` text NOT NULL,
	`customer_name` text NOT NULL,
	`vehicle_label` text NOT NULL,
	`sales_centavos` integer NOT NULL,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`scheduled_on` text,
	`created_at` integer NOT NULL,
	`created_on` text NOT NULL,
	`updated_at` integer NOT NULL,
	`started_at` integer,
	`cancelled_at` integer,
	`cancellation_reason` text,
	`shortages` text NOT NULL,
	FOREIGN KEY (`quotation_id`,`quotation_version`) REFERENCES `quotation_decisions`(`quotation_id`,`version`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "job_order_status_check" CHECK("job_orders"."status" IN ('scheduled','inProgress','completed','cancelled','reversed')),
	CONSTRAINT "job_order_amounts_check" CHECK(typeof("job_orders"."revision") = 'integer' AND "job_orders"."revision" > 0
    AND typeof("job_orders"."sales_centavos") = 'integer' AND "job_orders"."sales_centavos" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `job_orders_quotation_id_unique` ON `job_orders` (`quotation_id`);--> statement-breakpoint
CREATE INDEX `job_order_status_idx` ON `job_orders` (`status`,`updated_at`);--> statement-breakpoint
CREATE TABLE `job_reversals` (
	`job_id` integer PRIMARY KEY NOT NULL,
	`reversed_at` integer NOT NULL,
	`reason` text NOT NULL,
	FOREIGN KEY (`job_id`) REFERENCES `job_completions`(`job_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `stock_reservations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`job_id` integer NOT NULL,
	`lot_id` integer,
	`remnant_id` integer,
	`material_name` text NOT NULL,
	`stock_unit` text NOT NULL,
	`quantity_base` integer NOT NULL,
	`reserved_at` integer NOT NULL,
	`released_at` integer,
	`release_reason` text,
	`used_base` integer,
	FOREIGN KEY (`job_id`) REFERENCES `job_orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lot_id`) REFERENCES `inventory_lots`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`remnant_id`) REFERENCES `film_remnants`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_reservation_target_check" CHECK(typeof("stock_reservations"."quantity_base") = 'integer' AND "stock_reservations"."quantity_base" > 0
    AND (("stock_reservations"."lot_id" IS NOT NULL AND "stock_reservations"."remnant_id" IS NULL AND "stock_reservations"."stock_unit" IN ('mm','ml','piece'))
      OR ("stock_reservations"."lot_id" IS NULL AND "stock_reservations"."remnant_id" IS NOT NULL AND "stock_reservations"."quantity_base" = 1 AND "stock_reservations"."stock_unit" = 'piece'))),
	CONSTRAINT "stock_reservation_release_check" CHECK(
    ("stock_reservations"."released_at" IS NULL AND "stock_reservations"."release_reason" IS NULL AND "stock_reservations"."used_base" IS NULL)
    OR ("stock_reservations"."released_at" IS NOT NULL AND "stock_reservations"."released_at" >= "stock_reservations"."reserved_at" AND "stock_reservations"."release_reason" IS NOT NULL
      AND "stock_reservations"."release_reason" IN ('replanned','cancelled','completed') AND typeof("stock_reservations"."used_base") = 'integer'
      AND "stock_reservations"."used_base" BETWEEN 0 AND "stock_reservations"."quantity_base" AND ("stock_reservations"."release_reason" = 'completed' OR "stock_reservations"."used_base" = 0)))
);
--> statement-breakpoint
CREATE INDEX `stock_reservation_job_idx` ON `stock_reservations` (`job_id`,`id`);--> statement-breakpoint
CREATE INDEX `stock_reservation_active_lot_idx` ON `stock_reservations` (`lot_id`) WHERE "stock_reservations"."released_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `stock_reservation_active_job_lot_idx` ON `stock_reservations` (`job_id`,`lot_id`) WHERE "stock_reservations"."released_at" IS NULL AND "stock_reservations"."lot_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `stock_reservation_active_remnant_idx` ON `stock_reservations` (`remnant_id`) WHERE "stock_reservations"."released_at" IS NULL AND "stock_reservations"."remnant_id" IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER job_order_requires_approval BEFORE INSERT ON job_orders
WHEN NOT EXISTS (
  SELECT 1 FROM quotation_decisions
  WHERE quotation_id = NEW.quotation_id AND version = NEW.quotation_version AND outcome = 'approved'
)
BEGIN
  SELECT RAISE(ABORT, 'Job orders require an approved quotation version');
END;
--> statement-breakpoint
CREATE TRIGGER stock_reservation_insert_guard BEFORE INSERT ON stock_reservations
WHEN NEW.released_at IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM job_orders WHERE id = NEW.job_id AND status IN ('scheduled','inProgress')
  ) OR (NEW.lot_id IS NOT NULL AND NEW.quantity_base + coalesce((
    SELECT sum(quantity_base) FROM stock_reservations WHERE lot_id = NEW.lot_id AND released_at IS NULL
  ), 0) > coalesce((SELECT quantity_base FROM inventory_lots WHERE id = NEW.lot_id), 0))
  OR (NEW.remnant_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM film_remnants WHERE id = NEW.remnant_id AND available = 1
  ))
BEGIN
  SELECT RAISE(ABORT, 'Cannot reserve unavailable stock');
END;
--> statement-breakpoint
CREATE TRIGGER stock_reservation_release_only BEFORE UPDATE ON stock_reservations
WHEN OLD.released_at IS NOT NULL OR NEW.released_at IS NULL OR NEW.id IS NOT OLD.id
  OR NEW.job_id IS NOT OLD.job_id OR NEW.lot_id IS NOT OLD.lot_id OR NEW.remnant_id IS NOT OLD.remnant_id
  OR NEW.material_name IS NOT OLD.material_name OR NEW.stock_unit IS NOT OLD.stock_unit
  OR NEW.quantity_base IS NOT OLD.quantity_base OR NEW.reserved_at IS NOT OLD.reserved_at
BEGIN
  SELECT RAISE(ABORT, 'Stock reservations can only be released');
END;
--> statement-breakpoint
CREATE TRIGGER reserved_lot_balance_guard BEFORE UPDATE OF quantity_base ON inventory_lots
WHEN NEW.quantity_base < coalesce((
  SELECT sum(quantity_base) FROM stock_reservations WHERE lot_id = OLD.id AND released_at IS NULL
), 0)
BEGIN
  SELECT RAISE(ABORT, 'The lot quantity is reserved for a job');
END;
--> statement-breakpoint
CREATE TRIGGER reserved_remnant_balance_guard BEFORE UPDATE OF available ON film_remnants
WHEN NEW.available = 0 AND EXISTS (
  SELECT 1 FROM stock_reservations WHERE remnant_id = OLD.id AND released_at IS NULL
)
BEGIN
  SELECT RAISE(ABORT, 'The remnant is reserved for a job');
END;
--> statement-breakpoint
CREATE TRIGGER stock_reservations_no_delete BEFORE DELETE ON stock_reservations
BEGIN
  SELECT RAISE(ABORT, 'Stock reservation history is immutable');
END;
--> statement-breakpoint
CREATE TRIGGER job_completions_no_update BEFORE UPDATE ON job_completions
BEGIN
  SELECT RAISE(ABORT, 'Finalized job records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER job_completions_no_delete BEFORE DELETE ON job_completions
BEGIN
  SELECT RAISE(ABORT, 'Finalized job records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER job_material_usage_no_update BEFORE UPDATE ON job_material_usage
BEGIN
  SELECT RAISE(ABORT, 'Finalized job records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER job_material_usage_no_delete BEFORE DELETE ON job_material_usage
BEGIN
  SELECT RAISE(ABORT, 'Finalized job records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER job_labor_no_update BEFORE UPDATE ON job_labor
BEGIN
  SELECT RAISE(ABORT, 'Finalized job records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER job_labor_no_delete BEFORE DELETE ON job_labor
BEGIN
  SELECT RAISE(ABORT, 'Finalized job records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER job_reversals_no_update BEFORE UPDATE ON job_reversals
BEGIN
  SELECT RAISE(ABORT, 'Finalized job records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER job_reversals_no_delete BEFORE DELETE ON job_reversals
BEGIN
  SELECT RAISE(ABORT, 'Finalized job records are immutable');
END;
