CREATE TABLE `bot_status` (
	`id` integer PRIMARY KEY NOT NULL,
	`state` text NOT NULL,
	`action` text NOT NULL,
	`next_search_at` text,
	`next_weekly_at` text,
	`last_run_at` text,
	`last_result` text,
	`updated_at` text NOT NULL
);
