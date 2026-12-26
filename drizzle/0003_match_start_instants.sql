-- Reviewed before first application under ADR-024: preserve the referenced table.
ALTER TABLE `matches` ALTER COLUMN "externalId" TO "externalId" text;--> statement-breakpoint
ALTER TABLE `matches` ALTER COLUMN "homeScore" TO "homeScore" integer;--> statement-breakpoint
ALTER TABLE `matches` ALTER COLUMN "awayScore" TO "awayScore" integer;--> statement-breakpoint
ALTER TABLE `matches` ADD COLUMN `starts_at` integer
	CONSTRAINT "matches_start_valid" CHECK (`starts_at` IS NULL OR (typeof(`starts_at`) = 'integer' AND `starts_at` BETWEEN -8640000000000000 AND 8640000000000000))
	CONSTRAINT "matches_result_valid" CHECK ((`homeScore` IS NULL AND `awayScore` IS NULL) OR (typeof(`homeScore`) = 'integer' AND typeof(`awayScore`) = 'integer' AND `homeScore` >= 0 AND `awayScore` >= 0));