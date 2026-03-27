import {
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
  bigint,
  json,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * jobs: 每次逐字稿處理任務
 */
export const jobs = mysqlTable("jobs", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  /** 原始文件名稱 */
  originalFilename: varchar("originalFilename", { length: 512 }).notNull(),
  /** 文件 MIME 類型 */
  mimeType: varchar("mimeType", { length: 128 }).notNull(),
  /** S3 原始文件 key */
  fileKey: varchar("fileKey", { length: 1024 }),
  /** S3 原始文件 URL */
  fileUrl: text("fileUrl"),
  /** 文件大小（bytes） */
  fileSize: bigint("fileSize", { mode: "number" }),
  /** 處理狀態 */
  status: mysqlEnum("status", ["pending", "processing", "completed", "failed"])
    .default("pending")
    .notNull(),
  /** 處理進度 0-100 */
  progress: int("progress").default(0).notNull(),
  /** 進度描述訊息 */
  progressMessage: varchar("progressMessage", { length: 512 }),
  /** 使用者手動指定的主題/議程（可為空，空則 AI 自動分析） */
  userTopics: text("userTopics"),
  /** 偵測到的語言 */
  detectedLanguage: varchar("detectedLanguage", { length: 32 }),
  /** 切割後的段落數量 */
  segmentCount: int("segmentCount").default(0),
  /** 錯誤訊息 */
  errorMessage: text("errorMessage"),
  /** 處理開始時間 */
  startedAt: timestamp("startedAt"),
  /** 處理完成時間 */
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Job = typeof jobs.$inferSelect;
export type InsertJob = typeof jobs.$inferInsert;

/**
 * job_segments: 每個任務切割出的段落
 */
export const jobSegments = mysqlTable("job_segments", {
  id: int("id").autoincrement().primaryKey(),
  jobId: int("jobId").notNull(),
  /** 段落順序（從 1 開始） */
  order: int("order").notNull(),
  /** 主題標題 */
  title: varchar("title", { length: 512 }).notNull(),
  /** 段落原始文本（存 S3，此欄位存 S3 URL） */
  contentUrl: text("contentUrl"),
  /** S3 key */
  contentKey: varchar("contentKey", { length: 1024 }),
  /** 段落文本（短段落直接存 DB，長段落存 S3） */
  contentInline: text("contentInline"),
  /** AI 生成的摘要 */
  summary: text("summary"),
  /** 段落起始行號（估算） */
  startLine: int("startLine"),
  /** 段落結束行號（估算） */
  endLine: int("endLine"),
  /** 段落字數 */
  charCount: int("charCount"),
  /** 估算說話時長（分鐘，基於 150字/分鐘） */
  estimatedMinutes: int("estimatedMinutes"),
  /** 結構化摘要 JSON 字串（headline, keyPoints, decisions, keywords） */
  summaryStructured: text("summaryStructured"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type JobSegment = typeof jobSegments.$inferSelect;
export type InsertJobSegment = typeof jobSegments.$inferInsert;

/**
 * segment_translations: 段落翻譯快取
 */
export const segmentTranslations = mysqlTable("segment_translations", {
  id: int("id").autoincrement().primaryKey(),
  segmentId: int("segmentId").notNull(),
  /** 目標語言代碼 */
  targetLang: varchar("targetLang", { length: 10 }).notNull(),
  /** 翻譯後的標題 */
  translatedTitle: varchar("translatedTitle", { length: 512 }),
  /** 翻譯後的摘要 */
  translatedSummary: text("translatedSummary"),
  /** 翻譯後的結構化摘要 JSON */
  translatedSummaryStructured: text("translatedSummaryStructured"),
  /** 翻譯後的內容（短段落直接存 DB） */
  translatedContentInline: text("translatedContentInline"),
  /** 翻譯後的內容 S3 URL（長段落存 S3） */
  translatedContentUrl: text("translatedContentUrl"),
  /** 翻譯後的內容 S3 key */
  translatedContentKey: varchar("translatedContentKey", { length: 1024 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type SegmentTranslation = typeof segmentTranslations.$inferSelect;
export type InsertSegmentTranslation = typeof segmentTranslations.$inferInsert;
