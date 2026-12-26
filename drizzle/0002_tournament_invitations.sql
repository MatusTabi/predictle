CREATE TABLE `tournament_invite` (
	`tournament_id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`issued_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`tournament_id`) REFERENCES `tournament`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "tournament_invite_expiry_valid" CHECK("tournament_invite"."expires_at" > "tournament_invite"."issued_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tournament_invite_token_unique` ON `tournament_invite` (`token`);--> statement-breakpoint
-- Reviewed additive correction: see ADR-018. Never rebuild referenced tournaments.
ALTER TABLE `tournament` ADD COLUMN `joining_mode` text DEFAULT 'open' NOT NULL
	CONSTRAINT "tournament_joining_mode_valid" CHECK (`joining_mode` IN ('open', 'invite-only'));
