CREATE TABLE `supplier_payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`purchase_id` integer NOT NULL,
	`amount_centavos` integer NOT NULL,
	`occurred_on` text NOT NULL,
	`method` text NOT NULL,
	`reference` text NOT NULL,
	`note` text NOT NULL,
	`posted_at` integer NOT NULL,
	FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "supplier_payment_amount_check" CHECK(typeof("supplier_payments"."amount_centavos") = 'integer' AND "supplier_payments"."amount_centavos" BETWEEN 1 AND 9000000000),
	CONSTRAINT "supplier_payment_method_check" CHECK("supplier_payments"."method" IN ('cash', 'bank', 'eWallet', 'card', 'other')),
	CONSTRAINT "supplier_payment_date_check" CHECK(date("supplier_payments"."occurred_on", '+0 days') IS NOT NULL AND date("supplier_payments"."occurred_on", '+0 days') = "supplier_payments"."occurred_on")
);
--> statement-breakpoint
CREATE INDEX `supplier_payment_purchase_idx` ON `supplier_payments` (`purchase_id`);--> statement-breakpoint
CREATE INDEX `supplier_payment_date_idx` ON `supplier_payments` (`occurred_on`);--> statement-breakpoint
CREATE TABLE `supplier_refunds` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`payment_id` integer NOT NULL,
	`amount_centavos` integer NOT NULL,
	`occurred_on` text NOT NULL,
	`method` text NOT NULL,
	`reference` text NOT NULL,
	`reason` text NOT NULL,
	`posted_at` integer NOT NULL,
	FOREIGN KEY (`payment_id`) REFERENCES `supplier_payments`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "supplier_refund_amount_check" CHECK(typeof("supplier_refunds"."amount_centavos") = 'integer' AND "supplier_refunds"."amount_centavos" BETWEEN 1 AND 9000000000),
	CONSTRAINT "supplier_refund_method_check" CHECK("supplier_refunds"."method" IN ('cash', 'bank', 'eWallet', 'card', 'other')),
	CONSTRAINT "supplier_refund_date_check" CHECK(date("supplier_refunds"."occurred_on", '+0 days') IS NOT NULL AND date("supplier_refunds"."occurred_on", '+0 days') = "supplier_refunds"."occurred_on"),
	CONSTRAINT "supplier_refund_reason_check" CHECK(length(trim("supplier_refunds"."reason")) BETWEEN 1 AND 500)
);
--> statement-breakpoint
CREATE INDEX `supplier_refund_payment_idx` ON `supplier_refunds` (`payment_id`);--> statement-breakpoint
CREATE INDEX `supplier_refund_date_idx` ON `supplier_refunds` (`occurred_on`);
--> statement-breakpoint
CREATE TRIGGER supplier_payment_insert_guard BEFORE INSERT ON supplier_payments
WHEN EXISTS (SELECT 1 FROM supplier_payments WHERE id = NEW.id) OR NOT EXISTS (
  SELECT 1 FROM purchases s WHERE s.id = NEW.purchase_id AND s.source = 'purchase'
    AND NEW.amount_centavos + coalesce((
      SELECT sum(p.amount_centavos) FROM supplier_payments p WHERE p.purchase_id = s.id
    ), 0) - coalesce((
      SELECT sum(r.amount_centavos) FROM supplier_refunds r
      JOIN supplier_payments p ON p.id = r.payment_id WHERE p.purchase_id = s.id
    ), 0) <= coalesce((SELECT sum(i.cost_centavos) FROM purchase_items i WHERE i.receipt_id = s.id), 0)
)
BEGIN
  SELECT RAISE(ABORT, 'Payment exceeds the supplier purchase balance');
END;
--> statement-breakpoint
CREATE TRIGGER supplier_refund_insert_guard BEFORE INSERT ON supplier_refunds
WHEN EXISTS (SELECT 1 FROM supplier_refunds WHERE id = NEW.id) OR NOT EXISTS (
  SELECT 1 FROM supplier_payments p WHERE p.id = NEW.payment_id AND NEW.occurred_on >= p.occurred_on
    AND NEW.amount_centavos + coalesce((
      SELECT sum(r.amount_centavos) FROM supplier_refunds r WHERE r.payment_id = p.id
    ), 0) <= p.amount_centavos
)
BEGIN
  SELECT RAISE(ABORT, 'Refund exceeds the supplier payment or precedes its date');
END;
--> statement-breakpoint
CREATE TRIGGER supplier_payments_no_update BEFORE UPDATE ON supplier_payments
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER supplier_payments_no_delete BEFORE DELETE ON supplier_payments
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER supplier_refunds_no_update BEFORE UPDATE ON supplier_refunds
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER supplier_refunds_no_delete BEFORE DELETE ON supplier_refunds
BEGIN
  SELECT RAISE(ABORT, 'Posted finance records are immutable');
END;