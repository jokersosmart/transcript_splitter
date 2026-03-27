import { eq, desc, and } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, jobs, jobSegments, Job, InsertJob, JobSegment, InsertJobSegment } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) { console.warn("[Database] Cannot upsert user: database not available"); return; }
  try {
    const values: InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};
    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];
    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== undefined) { values.lastSignedIn = user.lastSignedIn; updateSet.lastSignedIn = user.lastSignedIn; }
    if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
    else if (user.openId === ENV.ownerOpenId) { values.role = 'admin'; updateSet.role = 'admin'; }
    if (!values.lastSignedIn) values.lastSignedIn = new Date();
    if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
    await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
  } catch (error) { console.error("[Database] Failed to upsert user:", error); throw error; }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// ─── Jobs ───────────────────────────────────────────────────────────────────

export async function createJob(data: InsertJob): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(jobs).values(data);
  return (result[0] as any).insertId as number;
}

export async function getJobById(id: number): Promise<Job | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
  return result[0];
}

export async function getJobsByUserId(userId: number): Promise<Job[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(jobs).where(eq(jobs.userId, userId)).orderBy(desc(jobs.createdAt));
}

export async function updateJobStatus(
  id: number,
  status: Job["status"],
  progress: number,
  progressMessage?: string,
  extra?: Partial<Job>
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const updateData: Partial<Job> = { status, progress, progressMessage, ...extra };
  if (status === "processing" && !extra?.startedAt) updateData.startedAt = new Date();
  if (status === "completed" || status === "failed") updateData.completedAt = new Date();
  await db.update(jobs).set(updateData).where(eq(jobs.id, id));
}

export async function updateJobProgress(id: number, progress: number, message: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.update(jobs).set({ progress, progressMessage: message }).where(eq(jobs.id, id));
}

// ─── Job Segments ────────────────────────────────────────────────────────────

export async function createJobSegments(segments: InsertJobSegment[]): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (segments.length === 0) return;
  // Insert in batches of 50
  for (let i = 0; i < segments.length; i += 50) {
    await db.insert(jobSegments).values(segments.slice(i, i + 50));
  }
}

export async function getSegmentsByJobId(jobId: number): Promise<JobSegment[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(jobSegments).where(eq(jobSegments.jobId, jobId)).orderBy(jobSegments.order);
}

export async function deleteSegmentsByJobId(jobId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(jobSegments).where(eq(jobSegments.jobId, jobId));
}
