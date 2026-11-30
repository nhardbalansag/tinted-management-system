CREATE TABLE `customer_service_history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`customer_id` integer NOT NULL,
	`vehicle_id` integer,
	`service_date` text NOT NULL,
	`service` text NOT NULL,
	`reference` text NOT NULL,
	`notes` text NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`,`vehicle_id`) REFERENCES `customer_vehicles`(`customer_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "customer_service_history_service_check" CHECK(length(trim("customer_service_history"."service")) BETWEEN 1 AND 120),
	CONSTRAINT "customer_service_history_date_check" CHECK(date("customer_service_history"."service_date", '+0 days') IS NOT NULL AND date("customer_service_history"."service_date", '+0 days') = "customer_service_history"."service_date")
);
--> statement-breakpoint
CREATE INDEX `customer_service_history_date_idx` ON `customer_service_history` (`customer_id`,`service_date`,`id`);--> statement-breakpoint
CREATE INDEX `customer_service_history_vehicle_idx` ON `customer_service_history` (`customer_id`,`vehicle_id`);--> statement-breakpoint
CREATE TABLE `customer_vehicles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`customer_id` integer NOT NULL,
	`make` text NOT NULL,
	`model` text NOT NULL,
	`year` integer,
	`plate` text,
	`color` text NOT NULL,
	`variant_id` integer,
	`notes` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`variant_id`) REFERENCES `vehicle_variants`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "customer_vehicle_name_check" CHECK(length(trim("customer_vehicles"."make")) BETWEEN 1 AND 100 AND length(trim("customer_vehicles"."model")) BETWEEN 1 AND 100),
	CONSTRAINT "customer_vehicle_year_check" CHECK("customer_vehicles"."year" IS NULL OR (typeof("customer_vehicles"."year") = 'integer' AND "customer_vehicles"."year" BETWEEN 1886 AND 2199)),
	CONSTRAINT "customer_vehicle_plate_check" CHECK("customer_vehicles"."plate" IS NULL OR (length("customer_vehicles"."plate") BETWEEN 2 AND 16 AND "customer_vehicles"."plate" NOT GLOB '*[^A-Z0-9]*')),
	CONSTRAINT "customer_vehicle_revision_check" CHECK(typeof("customer_vehicles"."revision") = 'integer' AND "customer_vehicles"."revision" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customer_vehicle_scope_idx` ON `customer_vehicles` (`customer_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `customer_vehicle_plate_idx` ON `customer_vehicles` (`customer_id`,`plate`);--> statement-breakpoint
CREATE INDEX `customer_vehicle_variant_idx` ON `customer_vehicles` (`variant_id`);--> statement-breakpoint
CREATE TABLE `customers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`email` text NOT NULL,
	`address` text NOT NULL,
	`notes` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	CONSTRAINT "customer_name_check" CHECK(length(trim("customers"."name")) BETWEEN 1 AND 120),
	CONSTRAINT "customer_revision_check" CHECK(typeof("customers"."revision") = 'integer' AND "customers"."revision" > 0)
);
--> statement-breakpoint
CREATE INDEX `customer_name_idx` ON `customers` (lower("name"),`id`);