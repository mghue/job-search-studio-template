CREATE TABLE `application_document_versions` (
	`draft_id` text NOT NULL,
	`revision` integer NOT NULL,
	`name` text NOT NULL,
	`job_description` text DEFAULT '' NOT NULL,
	`resume` text DEFAULT '' NOT NULL,
	`letter` text DEFAULT '' NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `application_document_versions_draft_revision_unique` ON `application_document_versions` (`draft_id`,`revision`);--> statement-breakpoint
CREATE TABLE `application_documents` (
	`draft_id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`job_description` text DEFAULT '' NOT NULL,
	`resume` text DEFAULT '' NOT NULL,
	`letter` text DEFAULT '' NOT NULL,
	`updated_at` text NOT NULL
);
