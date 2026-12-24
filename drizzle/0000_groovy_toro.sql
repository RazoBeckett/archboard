CREATE TABLE IF NOT EXISTS `project_live_shares` (
	`project_id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`share_id` text NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`tools` integer DEFAULT false NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `project_live_shares_share_id_unique` ON `project_live_shares` (`share_id`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `project_shares` (
	`project_id` text NOT NULL,
	`user_id` text NOT NULL,
	`profile_hash` text NOT NULL,
	`format` text NOT NULL,
	`artifact` text NOT NULL,
	`revision` text NOT NULL,
	`source_updated_at` integer NOT NULL,
	`published_at` integer NOT NULL,
	PRIMARY KEY(`project_id`, `user_id`, `format`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_project_shares_public` ON `project_shares` (`profile_hash`,`format`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`presentation` integer DEFAULT false NOT NULL,
	`node_count` integer NOT NULL,
	`compression_codec` text NOT NULL,
	`compression_data` text NOT NULL,
	`compression_original_size` integer NOT NULL,
	`workspace_id` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_projects_user_updated` ON `projects` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `user_auth_tokens` (
	`user_id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `user_auth_tokens_token_unique` ON `user_auth_tokens` (`token`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `user_skills` (
	`skill_id` text NOT NULL,
	`version` text NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`content` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`published_at` integer,
	PRIMARY KEY(`skill_id`, `version`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_user_skills_owner` ON `user_skills` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_user_skills_published` ON `user_skills` (`published_at`) WHERE "user_skills"."published_at" IS NOT NULL;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
