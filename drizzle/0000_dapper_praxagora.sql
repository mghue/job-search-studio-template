CREATE TABLE `leads` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`company` text NOT NULL,
	`location` text NOT NULL,
	`url` text NOT NULL,
	`source` text NOT NULL,
	`stage` text NOT NULL,
	`priority` text NOT NULL,
	`fit` text NOT NULL,
	`notes` text NOT NULL,
	`found_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `leads_url_unique` ON `leads` (`url`);--> statement-breakpoint
CREATE TABLE `search_profiles` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`headline` text NOT NULL,
	`locations` text NOT NULL,
	`target_roles` text NOT NULL,
	`strengths` text NOT NULL,
	`linkedin` text NOT NULL,
	`notes` text NOT NULL,
	`updated_at` text NOT NULL
);
