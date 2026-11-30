CREATE TABLE `quotation_decisions` (
	`quotation_id` integer NOT NULL,
	`version` integer NOT NULL,
	`outcome` text NOT NULL,
	`recorded_at` integer NOT NULL,
	`reference` text NOT NULL,
	PRIMARY KEY(`quotation_id`, `version`),
	FOREIGN KEY (`quotation_id`,`version`) REFERENCES `quotation_versions`(`quotation_id`,`version`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "quotation_decision_check" CHECK("quotation_decisions"."outcome" IN ('approved', 'declined'))
);
--> statement-breakpoint
CREATE TABLE `quotation_items` (
	`quotation_id` integer NOT NULL,
	`position` integer NOT NULL,
	`package_id` integer NOT NULL,
	`discount_type` text NOT NULL,
	`discount_value` integer NOT NULL,
	PRIMARY KEY(`quotation_id`, `position`),
	FOREIGN KEY (`quotation_id`) REFERENCES `quotations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`package_id`) REFERENCES `service_packages`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "quotation_item_position_check" CHECK(typeof("quotation_items"."position") = 'integer' AND "quotation_items"."position" BETWEEN 0 AND 11),
	CONSTRAINT "quotation_item_discount_check" CHECK(
    typeof("quotation_items"."discount_value") = 'integer' AND (
      ("quotation_items"."discount_type" = 'percent' AND "quotation_items"."discount_value" BETWEEN 0 AND 10000)
      OR ("quotation_items"."discount_type" = 'fixed' AND "quotation_items"."discount_value" BETWEEN 0 AND 9000000000)
    ))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quotation_item_package_idx` ON `quotation_items` (`quotation_id`,`package_id`);--> statement-breakpoint
CREATE INDEX `quotation_item_service_idx` ON `quotation_items` (`package_id`);--> statement-breakpoint
CREATE TABLE `quotation_versions` (
	`quotation_id` integer NOT NULL,
	`version` integer NOT NULL,
	`issued_at` integer NOT NULL,
	`issued_on` text NOT NULL,
	`valid_until` text NOT NULL,
	`selling_centavos` integer NOT NULL,
	`snapshot` text NOT NULL,
	PRIMARY KEY(`quotation_id`, `version`),
	FOREIGN KEY (`quotation_id`) REFERENCES `quotations`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "quotation_version_check" CHECK(typeof("quotation_versions"."version") = 'integer' AND "quotation_versions"."version" >= 1
    AND typeof("quotation_versions"."selling_centavos") = 'integer' AND "quotation_versions"."selling_centavos" >= 0 AND "quotation_versions"."valid_until" >= "quotation_versions"."issued_on")
);
--> statement-breakpoint
CREATE TABLE `quotations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`customer_id` integer NOT NULL,
	`customer_vehicle_id` integer,
	`template_id` integer,
	`number` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`latest_version` integer DEFAULT 0 NOT NULL,
	`shop_name` text NOT NULL,
	`shop_contact` text NOT NULL,
	`valid_until` text,
	`terms` text NOT NULL,
	`warranty` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`template_id`) REFERENCES `vehicle_variants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`,`customer_vehicle_id`) REFERENCES `customer_vehicles`(`customer_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "quotation_status_check" CHECK(
    "quotations"."status" IN ('draft', 'issued', 'approved', 'declined')
    AND ("quotations"."status" = 'draft' OR "quotations"."latest_version" > 0)
    AND (("quotations"."latest_version" = 0 AND "quotations"."number" IS NULL) OR ("quotations"."latest_version" > 0 AND "quotations"."number" IS NOT NULL))),
	CONSTRAINT "quotation_revision_check" CHECK(typeof("quotations"."revision") = 'integer' AND "quotations"."revision" >= 1
    AND typeof("quotations"."latest_version") = 'integer' AND "quotations"."latest_version" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quotations_number_unique` ON `quotations` (`number`);--> statement-breakpoint
CREATE INDEX `quotation_customer_idx` ON `quotations` (`customer_id`,`customer_vehicle_id`);--> statement-breakpoint
CREATE INDEX `quotation_template_idx` ON `quotations` (`template_id`);--> statement-breakpoint
CREATE INDEX `quotation_status_date_idx` ON `quotations` (`status`,`updated_at`);
--> statement-breakpoint
CREATE TRIGGER quotation_version_no_update BEFORE UPDATE ON quotation_versions
BEGIN
  SELECT RAISE(ABORT, 'Issued quotation versions are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER quotation_version_no_delete BEFORE DELETE ON quotation_versions
BEGIN
  SELECT RAISE(ABORT, 'Issued quotation versions are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER quotation_decision_no_update BEFORE UPDATE ON quotation_decisions
BEGIN
  SELECT RAISE(ABORT, 'Quotation decisions are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER quotation_decision_no_delete BEFORE DELETE ON quotation_decisions
BEGIN
  SELECT RAISE(ABORT, 'Quotation decisions are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER quotation_number_no_change BEFORE UPDATE OF number ON quotations
WHEN OLD.number IS NOT NULL AND NEW.number IS NOT OLD.number
BEGIN
  SELECT RAISE(ABORT, 'Issued quotation numbers are immutable');
END;