CREATE TABLE `job_cut_plans` (
	`job_id` integer NOT NULL,
	`plan_revision` integer NOT NULL,
	`snapshot` text NOT NULL,
	PRIMARY KEY(`job_id`, `plan_revision`),
	FOREIGN KEY (`job_id`) REFERENCES `job_orders`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "cut_plan_revision_check" CHECK(typeof("job_cut_plans"."plan_revision") = 'integer' and "job_cut_plans"."plan_revision" > 0),
	CONSTRAINT "cut_plan_snapshot_check" CHECK(
    json_valid("job_cut_plans"."snapshot")
    and json_extract("job_cut_plans"."snapshot", '$.jobId') is "job_cut_plans"."job_id"
    and json_extract("job_cut_plans"."snapshot", '$.planRevision') is "job_cut_plans"."plan_revision"
    and json_extract("job_cut_plans"."snapshot", '$.schemaVersion') is 1)
);

--> statement-breakpoint
CREATE TRIGGER job_cut_plans_no_update BEFORE UPDATE ON job_cut_plans
BEGIN
  SELECT RAISE(ABORT, 'Saved cut plan revisions are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER job_cut_plans_no_delete BEFORE DELETE ON job_cut_plans
BEGIN
  SELECT RAISE(ABORT, 'Saved cut plan revisions are immutable');
END;
--> statement-breakpoint
CREATE TRIGGER job_cut_plans_no_replace BEFORE INSERT ON job_cut_plans
WHEN EXISTS (SELECT 1 FROM job_cut_plans WHERE job_id = NEW.job_id AND plan_revision = NEW.plan_revision)
BEGIN
  SELECT RAISE(ABORT, 'Saved cut plan revisions are immutable');
END;
