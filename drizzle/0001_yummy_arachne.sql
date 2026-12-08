CREATE TABLE `session_announcement_settings` (
	`guild_id` text PRIMARY KEY NOT NULL,
	`channel_id` text NOT NULL,
	`role_id` text,
	`enabled` integer DEFAULT true NOT NULL,
	`reminder_minutes` integer DEFAULT 15 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `session_announcements` (
	`guild_id` text NOT NULL,
	`session_id` text NOT NULL,
	`channel_id` text NOT NULL,
	`message_id` text NOT NULL,
	`status` text NOT NULL,
	`fingerprint` text NOT NULL,
	`reminded_at` integer,
	`announced_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`guild_id`, `session_id`)
);
--> statement-breakpoint
CREATE INDEX `session_announcements_guild_id_idx` ON `session_announcements` (`guild_id`);