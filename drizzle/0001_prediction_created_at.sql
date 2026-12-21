DROP INDEX "user_email_unique";--> statement-breakpoint
DROP INDEX "matches_externalId_unique";--> statement-breakpoint
DROP INDEX "predictions_user_match_unique";--> statement-breakpoint
DROP INDEX "tournament_participant_user_tournament_unique";--> statement-breakpoint
DROP INDEX "tournament_slug_unique";--> statement-breakpoint
ALTER TABLE `predictions` ALTER COLUMN "createdAt" TO "createdAt" text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `matches_externalId_unique` ON `matches` (`externalId`);--> statement-breakpoint
CREATE UNIQUE INDEX `predictions_user_match_unique` ON `predictions` (`userId`,`matchId`);--> statement-breakpoint
CREATE UNIQUE INDEX `tournament_participant_user_tournament_unique` ON `tournament_participant` (`userId`,`tournamentId`);--> statement-breakpoint
CREATE UNIQUE INDEX `tournament_slug_unique` ON `tournament` (`slug`);