CREATE TABLE `expense_categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	CONSTRAINT "expense_category_name_check" CHECK(length(trim("expense_categories"."name")) BETWEEN 1 AND 80)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `expense_category_name_idx` ON `expense_categories` (lower("name"));--> statement-breakpoint
CREATE TABLE `expense_reversals` (
	`expense_id` integer PRIMARY KEY NOT NULL,
	`occurred_on` text NOT NULL,
	`reason` text NOT NULL,
	`posted_at` integer NOT NULL,
	FOREIGN KEY (`expense_id`) REFERENCES `expenses`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "expense_reversal_date_check" CHECK(date("expense_reversals"."occurred_on", '+0 days') IS NOT NULL AND date("expense_reversals"."occurred_on", '+0 days') = "expense_reversals"."occurred_on"),
	CONSTRAINT "expense_reversal_reason_check" CHECK(length(trim("expense_reversals"."reason")) BETWEEN 1 AND 500)
);
--> statement-breakpoint
CREATE INDEX `expense_reversal_date_idx` ON `expense_reversals` (`occurred_on`);--> statement-breakpoint
CREATE TABLE `expenses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category_id` integer NOT NULL,
	`category_name` text NOT NULL,
	`description` text NOT NULL,
	`payee` text NOT NULL,
	`amount_centavos` integer NOT NULL,
	`occurred_on` text NOT NULL,
	`method` text NOT NULL,
	`reference` text NOT NULL,
	`note` text NOT NULL,
	`posted_at` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `expense_categories`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "expense_amount_check" CHECK(typeof("expenses"."amount_centavos") = 'integer' AND "expenses"."amount_centavos" BETWEEN 1 AND 9000000000),
	CONSTRAINT "expense_method_check" CHECK("expenses"."method" IN ('cash', 'bank', 'eWallet', 'card', 'other')),
	CONSTRAINT "expense_date_check" CHECK(date("expenses"."occurred_on", '+0 days') IS NOT NULL AND date("expenses"."occurred_on", '+0 days') = "expenses"."occurred_on"),
	CONSTRAINT "expense_description_check" CHECK(length(trim("expenses"."description")) BETWEEN 1 AND 160)
);
--> statement-breakpoint
CREATE INDEX `expense_category_idx` ON `expenses` (`category_id`,`occurred_on`);--> statement-breakpoint
CREATE INDEX `expense_date_idx` ON `expenses` (`occurred_on`);--> statement-breakpoint
CREATE TABLE `payment_refunds` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`payment_id` integer NOT NULL,
	`amount_centavos` integer NOT NULL,
	`occurred_on` text NOT NULL,
	`method` text NOT NULL,
	`reference` text NOT NULL,
	`reason` text NOT NULL,
	`posted_at` integer NOT NULL,
	FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "payment_refund_amount_check" CHECK(typeof("payment_refunds"."amount_centavos") = 'integer' AND "payment_refunds"."amount_centavos" BETWEEN 1 AND 9000000000),
	CONSTRAINT "payment_refund_method_check" CHECK("payment_refunds"."method" IN ('cash', 'bank', 'eWallet', 'card', 'other')),
	CONSTRAINT "payment_refund_date_check" CHECK(date("payment_refunds"."occurred_on", '+0 days') IS NOT NULL AND date("payment_refunds"."occurred_on", '+0 days') = "payment_refunds"."occurred_on"),
	CONSTRAINT "payment_refund_reason_check" CHECK(length(trim("payment_refunds"."reason")) BETWEEN 1 AND 500)
);
--> statement-breakpoint
CREATE INDEX `payment_refund_payment_idx` ON `payment_refunds` (`payment_id`);--> statement-breakpoint
CREATE INDEX `payment_refund_date_idx` ON `payment_refunds` (`occurred_on`);--> statement-breakpoint
CREATE TABLE `payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`job_id` integer NOT NULL,
	`kind` text NOT NULL,
	`amount_centavos` integer NOT NULL,
	`occurred_on` text NOT NULL,
	`method` text NOT NULL,
	`reference` text NOT NULL,
	`note` text NOT NULL,
	`posted_at` integer NOT NULL,
	FOREIGN KEY (`job_id`) REFERENCES `job_orders`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "payment_amount_check" CHECK(typeof("payments"."amount_centavos") = 'integer' AND "payments"."amount_centavos" BETWEEN 1 AND 9000000000),
	CONSTRAINT "payment_kind_check" CHECK("payments"."kind" IN ('deposit', 'payment')),
	CONSTRAINT "payment_method_check" CHECK("payments"."method" IN ('cash', 'bank', 'eWallet', 'card', 'other')),
	CONSTRAINT "payment_date_check" CHECK(date("payments"."occurred_on", '+0 days') IS NOT NULL AND date("payments"."occurred_on", '+0 days') = "payments"."occurred_on")
);
--> statement-breakpoint
CREATE INDEX `payment_job_idx` ON `payments` (`job_id`,`occurred_on`,`id`);--> statement-breakpoint
CREATE INDEX `payment_date_idx` ON `payments` (`occurred_on`);
--> statement-breakpoint
INSERT INTO expense_categories (name) VALUES ('Rent'), ('Utilities'), ('Payroll'), ('Marketing'), ('Transport'), ('Maintenance'), ('Other');
--> statement-breakpoint
CREATE TRIGGER payment_insert_guard BEFORE INSERT ON payments
WHEN EXISTS (SELECT 1 FROM payments WHERE id = NEW.id) OR NOT EXISTS (
  SELECT 1 FROM job_orders j
  WHERE j.id = NEW.job_id AND j.status IN ('scheduled', 'inProgress', 'completed')
    AND NEW.amount_centavos + coalesce((
      SELECT sum(p.amount_centavos) FROM payments p WHERE p.job_id = j.id
    ), 0) - coalesce((
      SELECT sum(r.amount_centavos) FROM payment_refunds r JOIN payments p ON p.id = r.payment_id WHERE p.job_id = j.id
    ), 0) <= j.sales_centavos
)
BEGIN
  SELECT RAISE(ABORT, 'Payment exceeds the open job balance');
END;
--> statement-breakpoint
CREATE TRIGGER refund_insert_guard BEFORE INSERT ON payment_refunds
WHEN EXISTS (SELECT 1 FROM payment_refunds WHERE id = NEW.id) OR NOT EXISTS (
  SELECT 1 FROM payments p WHERE p.id = NEW.payment_id AND NEW.occurred_on >= p.occurred_on
    AND NEW.amount_centavos + coalesce((
      SELECT sum(r.amount_centavos) FROM payment_refunds r WHERE r.payment_id = p.id
    ), 0) <= p.amount_centavos
)
BEGIN
  SELECT RAISE(ABORT, 'Refund exceeds the original payment or precedes its date');
END;
--> statement-breakpoint
CREATE TRIGGER expense_insert_guard BEFORE INSERT ON expenses
WHEN EXISTS (SELECT 1 FROM expenses WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER expense_reversal_insert_guard BEFORE INSERT ON expense_reversals
WHEN EXISTS (SELECT 1 FROM expense_reversals WHERE expense_id = NEW.expense_id) OR NOT EXISTS (
  SELECT 1 FROM expenses e WHERE e.id = NEW.expense_id AND NEW.occurred_on >= e.occurred_on
)
BEGIN
  SELECT RAISE(ABORT, 'An expense reversal must follow its original and can occur once');
END;
--> statement-breakpoint
CREATE TRIGGER payments_no_update BEFORE UPDATE ON payments
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER payments_no_delete BEFORE DELETE ON payments
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER payment_refunds_no_update BEFORE UPDATE ON payment_refunds
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER payment_refunds_no_delete BEFORE DELETE ON payment_refunds
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER expenses_no_update BEFORE UPDATE ON expenses
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER expenses_no_delete BEFORE DELETE ON expenses
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER expense_reversals_no_update BEFORE UPDATE ON expense_reversals
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER expense_reversals_no_delete BEFORE DELETE ON expense_reversals
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
