CREATE TABLE `scout_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`summary` text NOT NULL,
	`details` text NOT NULL,
	`found_count` integer NOT NULL
);
