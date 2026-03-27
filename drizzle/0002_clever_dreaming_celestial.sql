CREATE TABLE `segment_translations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`segmentId` int NOT NULL,
	`targetLang` varchar(10) NOT NULL,
	`translatedTitle` varchar(512),
	`translatedSummary` text,
	`translatedSummaryStructured` text,
	`translatedContentInline` text,
	`translatedContentUrl` text,
	`translatedContentKey` varchar(1024),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `segment_translations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `job_segments` ADD `estimatedMinutes` int;--> statement-breakpoint
ALTER TABLE `job_segments` ADD `summaryStructured` text;