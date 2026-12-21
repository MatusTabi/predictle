CREATE TABLE `account` (
	`userId` text NOT NULL,
	`type` text NOT NULL,
	`provider` text NOT NULL,
	`providerAccountId` text NOT NULL,
	`refresh_token` text,
	`access_token` text,
	`expires_at` integer,
	`token_type` text,
	`scope` text,
	`id_token` text,
	`session_state` text,
	PRIMARY KEY(`provider`, `providerAccountId`),
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `session` (
	`sessionToken` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text,
	`email` text,
	`emailVerified` integer,
	`image` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verificationToken` (
	`identifier` text NOT NULL,
	`token` text NOT NULL,
	`expires` integer NOT NULL,
	PRIMARY KEY(`identifier`, `token`)
);
--> statement-breakpoint
CREATE TABLE `matches` (
	`id` text PRIMARY KEY NOT NULL,
	`externalId` text NOT NULL,
	`homeTeam` text NOT NULL,
	`awayTeam` text NOT NULL,
	`homeScore` integer DEFAULT 0,
	`awayScore` integer DEFAULT 0,
	`date` text NOT NULL,
	`time` text NOT NULL,
	`tournamentId` text,
	`group` text,
	FOREIGN KEY (`tournamentId`) REFERENCES `tournament`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `matches_externalId_unique` ON `matches` (`externalId`);--> statement-breakpoint
CREATE TABLE `predictions` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`matchId` text NOT NULL,
	`homeScore` integer NOT NULL,
	`awayScore` integer NOT NULL,
	`createdAt` text DEFAULT '2026-06-11T18:28:45.867Z' NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`matchId`) REFERENCES `matches`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `predictions_user_match_unique` ON `predictions` (`userId`,`matchId`);--> statement-breakpoint
CREATE TABLE `tournament_participant` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`tournamentId` text NOT NULL,
	`correctWinners` integer DEFAULT 0,
	`correctScores` integer DEFAULT 0,
	`totalPredictions` integer DEFAULT 0,
	`points` integer DEFAULT 0,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tournamentId`) REFERENCES `tournament`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tournament_participant_user_tournament_unique` ON `tournament_participant` (`userId`,`tournamentId`);--> statement-breakpoint
CREATE TABLE `tournament` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`category` text NOT NULL,
	`start_date` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tournament_slug_unique` ON `tournament` (`slug`);