CREATE TABLE `vehicle_makes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_make_name_idx` ON `vehicle_makes` (lower("name"));--> statement-breakpoint
CREATE TABLE `vehicle_models` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`make_id` integer NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`make_id`) REFERENCES `vehicle_makes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_model_make_name_idx` ON `vehicle_models` (`make_id`,lower("name"));--> statement-breakpoint
CREATE TABLE `vehicle_variants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`model_id` integer NOT NULL,
	`name` text NOT NULL,
	`generation` text NOT NULL,
	`year_from` integer NOT NULL,
	`year_to` integer NOT NULL,
	`body` text NOT NULL,
	`image_url` text NOT NULL,
	`notes` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`model_id`) REFERENCES `vehicle_models`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "vehicle_variant_years_check" CHECK(
    typeof("vehicle_variants"."year_from") = 'integer' AND typeof("vehicle_variants"."year_to") = 'integer'
    AND "vehicle_variants"."year_from" >= 1886 AND "vehicle_variants"."year_to" <= 2199 AND "vehicle_variants"."year_from" <= "vehicle_variants"."year_to"),
	CONSTRAINT "vehicle_variant_body_check" CHECK("vehicle_variants"."body" IN ('hatchback', 'sedan', 'suv', 'mpv', 'pickup', 'van', 'truck', 'custom')),
	CONSTRAINT "vehicle_variant_revision_check" CHECK(typeof("vehicle_variants"."revision") = 'integer' AND "vehicle_variants"."revision" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_variant_identity_idx` ON `vehicle_variants` (`model_id`,`year_from`,`year_to`,`body`,lower("generation"),lower("name"));--> statement-breakpoint
CREATE TABLE `vehicle_windows` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`variant_id` integer NOT NULL,
	`name` text NOT NULL,
	`position` text NOT NULL,
	`width_mm` integer NOT NULL,
	`height_mm` integer NOT NULL,
	`quantity` integer NOT NULL,
	`allowance_mm` integer NOT NULL,
	`optional` integer NOT NULL,
	`film_id` integer,
	`vlt_basis_points` integer,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`variant_id`) REFERENCES `vehicle_variants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`film_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "vehicle_window_position_check" CHECK("vehicle_windows"."position" IN
    ('windshield', 'frontSide', 'rearSide', 'rearWindshield', 'quarter', 'sunroof', 'custom')),
	CONSTRAINT "vehicle_window_dimensions_check" CHECK(
    typeof("vehicle_windows"."width_mm") = 'integer' AND "vehicle_windows"."width_mm" BETWEEN 1 AND 10000
    AND typeof("vehicle_windows"."height_mm") = 'integer' AND "vehicle_windows"."height_mm" BETWEEN 1 AND 10000
    AND typeof("vehicle_windows"."quantity") = 'integer' AND "vehicle_windows"."quantity" BETWEEN 1 AND 50
    AND typeof("vehicle_windows"."allowance_mm") = 'integer' AND "vehicle_windows"."allowance_mm" BETWEEN 0 AND 500
    AND "vehicle_windows"."optional" IN (0, 1)
    AND ("vehicle_windows"."vlt_basis_points" IS NULL OR (typeof("vehicle_windows"."vlt_basis_points") = 'integer' AND "vehicle_windows"."vlt_basis_points" BETWEEN 0 AND 10000))
    AND typeof("vehicle_windows"."sort_order") = 'integer' AND "vehicle_windows"."sort_order" BETWEEN 0 AND 29)
);
--> statement-breakpoint
CREATE INDEX `vehicle_window_variant_idx` ON `vehicle_windows` (`variant_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `vehicle_window_film_idx` ON `vehicle_windows` (`film_id`);
--> statement-breakpoint
CREATE TRIGGER `vehicle_window_film_insert`
BEFORE INSERT ON `vehicle_windows`
WHEN new.`film_id` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `materials` WHERE `id` = new.`film_id` AND `kind` = 'film')
BEGIN
  SELECT raise(ABORT, 'A vehicle window can reference a tint film only.');
END;
--> statement-breakpoint
CREATE TRIGGER `vehicle_window_film_update`
BEFORE UPDATE OF `film_id` ON `vehicle_windows`
WHEN new.`film_id` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `materials` WHERE `id` = new.`film_id` AND `kind` = 'film')
BEGIN
  SELECT raise(ABORT, 'A vehicle window can reference a tint film only.');
END;
--> statement-breakpoint
CREATE TRIGGER `vehicle_template_film_kind_guard`
BEFORE UPDATE OF `kind` ON `materials`
WHEN old.`kind` = 'film' AND new.`kind` <> 'film'
  AND EXISTS (SELECT 1 FROM `vehicle_windows` WHERE `film_id` = old.`id`)
BEGIN
  SELECT raise(ABORT, 'This tint film is assigned to a vehicle window.');
END;
