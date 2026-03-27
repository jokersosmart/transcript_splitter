CREATE TABLE `job_segments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`jobId` int NOT NULL,
	`order` int NOT NULL,
	`title` varchar(512) NOT NULL,
	`contentUrl` text,
	`contentKey` varchar(1024),
	`contentInline` text,
	`summary` text,
	`startLine` int,
	`endLine` int,
	`charCount` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `job_segments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`originalFilename` varchar(512) NOT NULL,
	`mimeType` varchar(128) NOT NULL,
	`fileKey` varchar(1024),
	`fileUrl` text,
	`fileSize` bigint,
	`status` enum('pending','processing','completed','failed') NOT NULL DEFAULT 'pending',
	`progress` int NOT NULL DEFAULT 0,
	`progressMessage` varchar(512),
	`userTopics` text,
	`detectedLanguage` varchar(32),
	`segmentCount` int DEFAULT 0,
	`errorMessage` text,
	`startedAt` timestamp,
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `jobs_id` PRIMARY KEY(`id`)
);
