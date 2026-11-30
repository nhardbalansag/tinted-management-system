CREATE TABLE `labor_rates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`hourly_centavos` integer NOT NULL,
	CONSTRAINT "labor_rates_amount_check" CHECK(typeof("labor_rates"."hourly_centavos") = 'integer' AND "labor_rates"."hourly_centavos" BETWEEN 0 AND 9000000000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `labor_rates_name_idx` ON `labor_rates` (lower("name"));--> statement-breakpoint
CREATE TABLE `pricing_defaults` (
	`id` integer PRIMARY KEY NOT NULL,
	`method` text NOT NULL,
	`value` integer NOT NULL,
	`minimum_profit_centavos` integer NOT NULL,
	`max_discount_basis_points` integer NOT NULL,
	`rounding_centavos` integer NOT NULL,
	CONSTRAINT "pricing_defaults_singleton" CHECK("pricing_defaults"."id" = 1),
	CONSTRAINT "pricing_default_values_check" CHECK(
    typeof("pricing_defaults"."value") = 'integer' AND (
      ("pricing_defaults"."method" IN ('manual', 'fixedProfit') AND "pricing_defaults"."value" BETWEEN 0 AND 9000000000)
      OR ("pricing_defaults"."method" = 'markup' AND "pricing_defaults"."value" BETWEEN 0 AND 100000)
      OR ("pricing_defaults"."method" = 'margin' AND "pricing_defaults"."value" BETWEEN 0 AND 9999))
    AND typeof("pricing_defaults"."minimum_profit_centavos") = 'integer' AND "pricing_defaults"."minimum_profit_centavos" BETWEEN 0 AND 9000000000
    AND typeof("pricing_defaults"."max_discount_basis_points") = 'integer' AND "pricing_defaults"."max_discount_basis_points" BETWEEN 0 AND 10000
    AND typeof("pricing_defaults"."rounding_centavos") = 'integer' AND "pricing_defaults"."rounding_centavos" BETWEEN 1 AND 9000000000)
);
--> statement-breakpoint
CREATE TABLE `service_materials` (
	`package_id` integer NOT NULL,
	`material_id` integer NOT NULL,
	`quantity_base` integer NOT NULL,
	PRIMARY KEY(`package_id`, `material_id`),
	FOREIGN KEY (`package_id`) REFERENCES `service_packages`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "service_material_quantity_check" CHECK(typeof("service_materials"."quantity_base") = 'integer' AND "service_materials"."quantity_base" BETWEEN 1 AND 1000000000)
);
--> statement-breakpoint
CREATE INDEX `service_material_idx` ON `service_materials` (`material_id`);--> statement-breakpoint
CREATE TABLE `service_packages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`coverage` text NOT NULL,
	`include_optional` integer NOT NULL,
	`film_id` integer,
	`waste_basis_points` integer NOT NULL,
	`allow_rotation` integer NOT NULL,
	`labor_rate_id` integer,
	`labor_minutes` integer NOT NULL,
	`equipment_centavos` integer NOT NULL,
	`additional_centavos` integer NOT NULL,
	`overhead_type` text NOT NULL,
	`overhead_value` integer NOT NULL,
	`price_method` text,
	`price_value` integer,
	FOREIGN KEY (`film_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`labor_rate_id`) REFERENCES `labor_rates`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "service_package_scope_check" CHECK(
    "service_packages"."coverage" IN ('all', 'positions', 'none') AND ("service_packages"."coverage" != 'none' OR "service_packages"."film_id" IS NULL)
    AND "service_packages"."include_optional" IN (0, 1) AND "service_packages"."allow_rotation" IN (0, 1)),
	CONSTRAINT "service_package_inputs_check" CHECK(
    typeof("service_packages"."revision") = 'integer' AND "service_packages"."revision" >= 1
    AND typeof("service_packages"."waste_basis_points") = 'integer' AND "service_packages"."waste_basis_points" BETWEEN 0 AND 10000
    AND typeof("service_packages"."labor_minutes") = 'integer' AND "service_packages"."labor_minutes" BETWEEN 0 AND 6000
    AND ("service_packages"."labor_minutes" = 0 OR "service_packages"."labor_rate_id" IS NOT NULL)
    AND typeof("service_packages"."equipment_centavos") = 'integer' AND "service_packages"."equipment_centavos" BETWEEN 0 AND 9000000000
    AND typeof("service_packages"."additional_centavos") = 'integer' AND "service_packages"."additional_centavos" BETWEEN 0 AND 9000000000
    AND typeof("service_packages"."overhead_value") = 'integer'
    AND (("service_packages"."overhead_type" = 'fixed' AND "service_packages"."overhead_value" BETWEEN 0 AND 9000000000)
      OR ("service_packages"."overhead_type" = 'percent' AND "service_packages"."overhead_value" BETWEEN 0 AND 10000))),
	CONSTRAINT "service_package_price_check" CHECK(
    ("service_packages"."price_method" IS NULL AND "service_packages"."price_value" IS NULL)
    OR ("service_packages"."price_method" IS NOT NULL AND typeof("service_packages"."price_value") = 'integer' AND (
      ("service_packages"."price_method" IN ('manual', 'fixedProfit') AND "service_packages"."price_value" BETWEEN 0 AND 9000000000)
      OR ("service_packages"."price_method" = 'markup' AND "service_packages"."price_value" BETWEEN 0 AND 100000)
      OR ("service_packages"."price_method" = 'margin' AND "service_packages"."price_value" BETWEEN 0 AND 9999)
    )))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_packages_name_idx` ON `service_packages` (lower("name"));--> statement-breakpoint
CREATE INDEX `service_package_film_idx` ON `service_packages` (`film_id`);--> statement-breakpoint
CREATE INDEX `service_package_labor_idx` ON `service_packages` (`labor_rate_id`);--> statement-breakpoint
CREATE TABLE `service_vehicle_prices` (
	`package_id` integer NOT NULL,
	`vehicle_id` integer NOT NULL,
	`method` text NOT NULL,
	`value` integer NOT NULL,
	PRIMARY KEY(`package_id`, `vehicle_id`),
	FOREIGN KEY (`package_id`) REFERENCES `service_packages`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicle_variants`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "service_vehicle_price_check" CHECK(
    typeof("service_vehicle_prices"."value") = 'integer' AND (
      ("service_vehicle_prices"."method" IN ('manual', 'fixedProfit') AND "service_vehicle_prices"."value" BETWEEN 0 AND 9000000000)
      OR ("service_vehicle_prices"."method" = 'markup' AND "service_vehicle_prices"."value" BETWEEN 0 AND 100000)
      OR ("service_vehicle_prices"."method" = 'margin' AND "service_vehicle_prices"."value" BETWEEN 0 AND 9999)))
);
--> statement-breakpoint
CREATE INDEX `service_vehicle_price_vehicle_idx` ON `service_vehicle_prices` (`vehicle_id`);--> statement-breakpoint
CREATE TABLE `service_windows` (
	`package_id` integer NOT NULL,
	`position` text NOT NULL,
	PRIMARY KEY(`package_id`, `position`),
	FOREIGN KEY (`package_id`) REFERENCES `service_packages`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "service_window_position_check" CHECK("service_windows"."position" IN
    ('windshield', 'frontSide', 'rearSide', 'rearWindshield', 'quarter', 'sunroof', 'custom'))
);

--> statement-breakpoint
INSERT INTO `pricing_defaults` (`id`, `method`, `value`, `minimum_profit_centavos`, `max_discount_basis_points`, `rounding_centavos`)
VALUES (1, 'markup', 0, 0, 10000, 1);
--> statement-breakpoint
CREATE TRIGGER `service_package_film_insert`
BEFORE INSERT ON `service_packages`
WHEN new.`film_id` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `materials` WHERE `id` = new.`film_id` AND `kind` = 'film')
BEGIN
  SELECT raise(ABORT, 'A package film must be tint film.');
END;
--> statement-breakpoint
CREATE TRIGGER `service_package_film_update`
BEFORE UPDATE OF `film_id` ON `service_packages`
WHEN new.`film_id` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `materials` WHERE `id` = new.`film_id` AND `kind` = 'film')
BEGIN
  SELECT raise(ABORT, 'A package film must be tint film.');
END;
--> statement-breakpoint
CREATE TRIGGER `service_material_kind_insert`
BEFORE INSERT ON `service_materials`
WHEN NOT EXISTS (SELECT 1 FROM `materials` WHERE `id` = new.`material_id` AND `kind` = 'supply')
BEGIN
  SELECT raise(ABORT, 'A package consumable must be a supply.');
END;
--> statement-breakpoint
CREATE TRIGGER `service_material_kind_update`
BEFORE UPDATE OF `material_id` ON `service_materials`
WHEN NOT EXISTS (SELECT 1 FROM `materials` WHERE `id` = new.`material_id` AND `kind` = 'supply')
BEGIN
  SELECT raise(ABORT, 'A package consumable must be a supply.');
END;
--> statement-breakpoint
CREATE TRIGGER `service_material_unit_guard`
BEFORE UPDATE OF `kind`, `stock_unit` ON `materials`
WHEN (old.`kind` <> new.`kind` OR old.`stock_unit` <> new.`stock_unit`)
  AND (EXISTS (SELECT 1 FROM `service_materials` WHERE `material_id` = old.`id`)
    OR EXISTS (SELECT 1 FROM `service_packages` WHERE `film_id` = old.`id`))
BEGIN
  SELECT raise(ABORT, 'A service package uses this material and stock unit.');
END;
