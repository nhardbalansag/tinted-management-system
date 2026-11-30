CREATE TABLE `material_categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `material_categories_name_idx` ON `material_categories` (lower("name"));--> statement-breakpoint
CREATE TABLE `materials` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`category_id` integer NOT NULL,
	`supplier_id` integer,
	`brand` text NOT NULL,
	`stock_unit` text NOT NULL,
	`purchase_unit` text NOT NULL,
	`purchase_quantity_base` integer NOT NULL,
	`purchase_cost_centavos` integer NOT NULL,
	`low_stock_threshold_base` integer,
	`film_type` text,
	`roll_width_mm` integer,
	`vlt_basis_points` integer,
	`warranty_months` integer,
	FOREIGN KEY (`category_id`) REFERENCES `material_categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`stock_unit`) REFERENCES `units`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`purchase_unit`) REFERENCES `units`(`code`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "materials_kind_check" CHECK("materials"."kind" IN ('film', 'supply', 'equipment')),
	CONSTRAINT "materials_stock_unit_check" CHECK("materials"."stock_unit" IN ('mm', 'ml', 'piece')),
	CONSTRAINT "materials_purchase_values_check" CHECK(
    typeof("materials"."purchase_quantity_base") = 'integer' AND "materials"."purchase_quantity_base" BETWEEN 1 AND 1000000000
    AND typeof("materials"."purchase_cost_centavos") = 'integer' AND "materials"."purchase_cost_centavos" BETWEEN 0 AND 9000000000
    AND ("materials"."low_stock_threshold_base" IS NULL OR (
      typeof("materials"."low_stock_threshold_base") = 'integer' AND "materials"."low_stock_threshold_base" BETWEEN 0 AND 1000000000
    ))),
	CONSTRAINT "materials_film_values_check" CHECK(
    ("materials"."kind" = 'film' AND "materials"."stock_unit" = 'mm' AND "materials"."purchase_unit" = 'roll'
      AND "materials"."film_type" IS NOT NULL AND "materials"."film_type" IN
        ('dyed', 'carbon', 'metallic', 'ceramic', 'nanoCeramic', 'security', 'clearHeatRejection')
      AND typeof("materials"."roll_width_mm") = 'integer' AND "materials"."roll_width_mm" BETWEEN 1 AND 10000
      AND "materials"."purchase_quantity_base" <= 1000000
      AND typeof("materials"."vlt_basis_points") = 'integer' AND "materials"."vlt_basis_points" BETWEEN 0 AND 10000
      AND ("materials"."warranty_months" IS NULL OR (
        typeof("materials"."warranty_months") = 'integer' AND "materials"."warranty_months" BETWEEN 0 AND 600
      )))
    OR ("materials"."kind" != 'film' AND "materials"."film_type" IS NULL AND "materials"."roll_width_mm" IS NULL
      AND "materials"."vlt_basis_points" IS NULL AND "materials"."warranty_months" IS NULL)),
	CONSTRAINT "materials_equipment_packing_check" CHECK(
    "materials"."kind" != 'equipment' OR ("materials"."stock_unit" = 'piece' AND "materials"."purchase_unit" IN ('piece', 'pack'))),
	CONSTRAINT "materials_supply_packing_check" CHECK(
    "materials"."kind" != 'supply'
    OR ("materials"."stock_unit" = 'mm' AND "materials"."purchase_unit" IN ('mm', 'm', 'roll', 'pack'))
    OR ("materials"."stock_unit" = 'ml' AND "materials"."purchase_unit" IN ('ml', 'l', 'pack'))
    OR ("materials"."stock_unit" = 'piece' AND "materials"."purchase_unit" IN ('piece', 'roll', 'pack')))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `materials_code_idx` ON `materials` (`code`);--> statement-breakpoint
CREATE INDEX `materials_category_idx` ON `materials` (`category_id`);--> statement-breakpoint
CREATE INDEX `materials_supplier_idx` ON `materials` (`supplier_id`);--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`contact_name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`notes` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `suppliers_name_idx` ON `suppliers` (lower("name"));--> statement-breakpoint
CREATE TABLE `units` (
	`code` text PRIMARY KEY NOT NULL
);

--> statement-breakpoint
INSERT INTO `units` (`code`) VALUES ('mm'), ('m'), ('ml'), ('l'), ('piece'), ('roll'), ('pack');
--> statement-breakpoint
INSERT INTO `material_categories` (`name`) VALUES ('Tint film'), ('Consumables'), ('Equipment');
