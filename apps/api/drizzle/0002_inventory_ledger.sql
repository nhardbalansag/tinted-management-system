CREATE TABLE `film_remnants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lot_id` integer NOT NULL,
	`source_movement_id` integer NOT NULL,
	`width_mm` integer NOT NULL,
	`length_mm` integer NOT NULL,
	`cost_centavos` integer NOT NULL,
	`available` integer NOT NULL,
	FOREIGN KEY (`lot_id`) REFERENCES `inventory_lots`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_movement_id`) REFERENCES `stock_movements`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "film_remnant_values_check" CHECK(
    typeof("film_remnants"."width_mm") = 'integer' AND "film_remnants"."width_mm" BETWEEN 1 AND 10000
    AND typeof("film_remnants"."length_mm") = 'integer' AND "film_remnants"."length_mm" BETWEEN 1 AND 1000000
    AND typeof("film_remnants"."cost_centavos") = 'integer' AND "film_remnants"."cost_centavos" BETWEEN 0 AND 9000000000
    AND "film_remnants"."available" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `film_remnants_source_movement_id_unique` ON `film_remnants` (`source_movement_id`);--> statement-breakpoint
CREATE INDEX `film_remnant_lot_idx` ON `film_remnants` (`lot_id`);--> statement-breakpoint
CREATE TABLE `inventory_lots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`purchase_item_id` integer NOT NULL,
	`quantity_base` integer NOT NULL,
	`original_quantity_base` integer NOT NULL,
	`original_cost_centavos` integer NOT NULL,
	FOREIGN KEY (`purchase_item_id`) REFERENCES `purchase_items`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "inventory_lot_bounds_check" CHECK(
    typeof("inventory_lots"."original_quantity_base") = 'integer' AND "inventory_lots"."original_quantity_base" BETWEEN 1 AND 1000000000
    AND typeof("inventory_lots"."quantity_base") = 'integer' AND "inventory_lots"."quantity_base" BETWEEN 0 AND "inventory_lots"."original_quantity_base"
    AND typeof("inventory_lots"."original_cost_centavos") = 'integer' AND "inventory_lots"."original_cost_centavos" BETWEEN 0 AND 9000000000)
);
--> statement-breakpoint
CREATE INDEX `inventory_lot_item_idx` ON `inventory_lots` (`purchase_item_id`);--> statement-breakpoint
CREATE TABLE `inventory_operations` (
	`id` text PRIMARY KEY NOT NULL,
	`digest` text NOT NULL,
	`result_id` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `purchase_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`receipt_id` integer NOT NULL,
	`material_id` integer NOT NULL,
	`quantity_base` integer NOT NULL,
	`roll_count` integer NOT NULL,
	`width_mm` integer,
	`cost_centavos` integer NOT NULL,
	FOREIGN KEY (`receipt_id`) REFERENCES `purchases`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "purchase_item_values_check" CHECK(
    typeof("purchase_items"."quantity_base") = 'integer' AND "purchase_items"."quantity_base" BETWEEN 1 AND 1000000000
    AND typeof("purchase_items"."cost_centavos") = 'integer' AND "purchase_items"."cost_centavos" BETWEEN 0 AND 9000000000
    AND typeof("purchase_items"."roll_count") = 'integer' AND "purchase_items"."roll_count" BETWEEN 1 AND 100
    AND ("purchase_items"."width_mm" IS NOT NULL OR "purchase_items"."roll_count" = 1)
    AND ("purchase_items"."width_mm" IS NULL OR (typeof("purchase_items"."width_mm") = 'integer' AND "purchase_items"."width_mm" BETWEEN 1 AND 10000
      AND "purchase_items"."quantity_base" <= 1000000)))
);
--> statement-breakpoint
CREATE INDEX `purchase_items_receipt_idx` ON `purchase_items` (`receipt_id`);--> statement-breakpoint
CREATE INDEX `purchase_items_material_idx` ON `purchase_items` (`material_id`);--> statement-breakpoint
CREATE TABLE `purchases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`supplier_id` integer,
	`received_on` text NOT NULL,
	`reference` text NOT NULL,
	`note` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "purchase_source_check" CHECK("purchases"."source" IN ('purchase', 'opening', 'countIncrease'))
);
--> statement-breakpoint
CREATE INDEX `purchases_supplier_idx` ON `purchases` (`supplier_id`);--> statement-breakpoint
CREATE INDEX `purchases_received_idx` ON `purchases` (`received_on`);--> statement-breakpoint
CREATE TABLE `stock_movements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`lot_id` integer NOT NULL,
	`remnant_id` integer,
	`reversal_of_id` integer,
	`quantity_delta` integer NOT NULL,
	`value_delta_centavos` integer NOT NULL,
	`created_at` integer NOT NULL,
	`note` text NOT NULL,
	FOREIGN KEY (`lot_id`) REFERENCES `inventory_lots`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`remnant_id`) REFERENCES `film_remnants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reversal_of_id`) REFERENCES `stock_movements`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_movement_kind_check" CHECK("stock_movements"."kind" IN
    ('received', 'opening', 'countIncrease', 'used', 'damaged', 'waste', 'returned', 'countDecrease', 'remnantAdded', 'reversal')),
	CONSTRAINT "stock_movement_target_check" CHECK(
    (("stock_movements"."remnant_id" IS NULL AND "stock_movements"."quantity_delta" != 0)
      OR ("stock_movements"."remnant_id" IS NOT NULL AND "stock_movements"."quantity_delta" = 0))
    AND (("stock_movements"."kind" = 'reversal' AND "stock_movements"."reversal_of_id" IS NOT NULL)
      OR ("stock_movements"."kind" != 'reversal' AND "stock_movements"."reversal_of_id" IS NULL)))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_movements_reversal_of_id_unique` ON `stock_movements` (`reversal_of_id`);--> statement-breakpoint
CREATE INDEX `stock_movement_lot_idx` ON `stock_movements` (`lot_id`,`id`);--> statement-breakpoint
CREATE INDEX `stock_movement_remnant_idx` ON `stock_movements` (`remnant_id`);
--> statement-breakpoint
CREATE TRIGGER `inventory_material_unit_guard`
BEFORE UPDATE OF `kind`, `stock_unit` ON `materials`
WHEN (old.`kind` <> new.`kind` OR old.`stock_unit` <> new.`stock_unit`)
  AND EXISTS (SELECT 1 FROM `purchase_items` WHERE `material_id` = old.`id`)
BEGIN
  SELECT raise(ABORT, 'Inventory history locks the material kind and stock unit.');
END;
--> statement-breakpoint
CREATE TRIGGER `stock_movements_no_update`
BEFORE UPDATE ON `stock_movements`
BEGIN
  SELECT raise(ABORT, 'Record a reversal to correct a stock movement.');
END;
--> statement-breakpoint
CREATE TRIGGER `stock_movements_no_delete`
BEFORE DELETE ON `stock_movements`
BEGIN
  SELECT raise(ABORT, 'Record a reversal to correct a stock movement.');
END;
