CREATE TABLE `workspace_links` (
	`guild_id` text PRIMARY KEY NOT NULL,
	`workspace_id` integer NOT NULL,
	`api_url` text NOT NULL,
	`api_key` text,
	`linked_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
