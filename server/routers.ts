import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  createJob,
  getJobById,
  getJobsByUserId,
  getSegmentsByJobId,
} from "./db";
import { enqueueJob } from "./jobProcessor";
import { storagePut } from "./storage";
import { nanoid } from "nanoid";
import express from "express";
import multer from "multer";
import {
  SUPPORTED_LANGUAGES,
  isValidLang,
  translateSegment,
  translateJob,
  getCachedTranslation,
  type LangCode,
} from "./translator";

// ─── Multer 設定（記憶體儲存，最大 200MB） ───────────────────────────────────
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024 * 1024 },
});

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  jobs: router({
    /** 取得目前使用者的所有任務 */
    list: protectedProcedure.query(async ({ ctx }) => {
      const jobs = await getJobsByUserId(ctx.user.id);
      return jobs;
    }),

    /** 取得單一任務詳情（含進度） */
    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ ctx, input }) => {
        const job = await getJobById(input.id);
        if (!job) throw new TRPCError({ code: "NOT_FOUND", message: "任務不存在" });
        if (job.userId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        return job;
      }),

    /** 取得任務的所有段落 */
    segments: protectedProcedure
      .input(z.object({ jobId: z.number() }))
      .query(async ({ ctx, input }) => {
        const job = await getJobById(input.jobId);
        if (!job) throw new TRPCError({ code: "NOT_FOUND" });
        if (job.userId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        const segments = await getSegmentsByJobId(input.jobId);
        return segments;
      }),

    /** 刪除任務 */
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const { getDb } = await import("./db");
        const { jobs } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        const job = await getJobById(input.id);
        if (!job) throw new TRPCError({ code: "NOT_FOUND" });
        if (job.userId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        const db = await getDb();
        if (db) await db.delete(jobs).where(eq(jobs.id, input.id));
        return { success: true };
      }),
  }),

  translation: router({
    /** 取得支援的語言列表 */
    languages: publicProcedure.query(() => {
      return Object.entries(SUPPORTED_LANGUAGES).map(([code, name]) => ({
        code,
        name,
      }));
    }),

    /** 翻譯單個段落 */
    translateSegment: protectedProcedure
      .input(
        z.object({
          segmentId: z.number(),
          targetLang: z.string(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (!isValidLang(input.targetLang)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `不支援的語言: ${input.targetLang}`,
          });
        }
        // 驗證權限
        const { getDb } = await import("./db");
        const { jobSegments, jobs } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const segs = await db
          .select()
          .from(jobSegments)
          .where(eq(jobSegments.id, input.segmentId))
          .limit(1);
        if (!segs[0]) throw new TRPCError({ code: "NOT_FOUND" });
        const jobRows = await db
          .select()
          .from(jobs)
          .where(eq(jobs.id, segs[0].jobId))
          .limit(1);
        if (!jobRows[0] || jobRows[0].userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }

        const result = await translateSegment(
          input.segmentId,
          input.targetLang as LangCode
        );
        return result;
      }),

    /** 翻譯整個任務的所有段落 */
    translateJob: protectedProcedure
      .input(
        z.object({
          jobId: z.number(),
          targetLang: z.string(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (!isValidLang(input.targetLang)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `不支援的語言: ${input.targetLang}`,
          });
        }
        const job = await getJobById(input.jobId);
        if (!job) throw new TRPCError({ code: "NOT_FOUND" });
        if (job.userId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });

        await translateJob(input.jobId, input.targetLang as LangCode);
        return { success: true };
      }),

    /** 取得某段落的已快取翻譯 */
    getTranslation: protectedProcedure
      .input(
        z.object({
          segmentId: z.number(),
          targetLang: z.string(),
        })
      )
      .query(async ({ input }) => {
        if (!isValidLang(input.targetLang)) return null;
        const cached = await getCachedTranslation(
          input.segmentId,
          input.targetLang as LangCode
        );
        if (!cached) return null;
        return {
          translatedTitle: cached.translatedTitle,
          translatedSummary: cached.translatedSummary,
          translatedSummaryStructured: cached.translatedSummaryStructured,
        };
      }),
  }),
});

export type AppRouter = typeof appRouter;

/**
 * 註冊 REST 路由（文件上傳需要 multipart/form-data）
 * 在 server/_core/index.ts 中呼叫此函數
 */
export function registerRestRoutes(app: express.Express) {
  // 文件上傳端點
  app.post(
    "/api/upload",
    upload.single("file"),
    async (req: any, res: any) => {
      try {
        if (!req.file) {
          return res.status(400).json({ error: "未提供文件" });
        }

        // 驗證 session
        const { sdk } = await import("./_core/sdk");
        let user: any = null;
        try {
          user = await sdk.authenticateRequest(req);
        } catch {
          return res.status(401).json({ error: "未登入，請先登入後再上傳" });
        }
        if (!user) {
          return res.status(401).json({ error: "未登入" });
        }

        const { originalname, mimetype, buffer, size } = req.file;
        const userTopics = req.body.userTopics || null;

        // 上傳原始文件到 S3
        const fileKey = `uploads/${user.id}-${nanoid(8)}-${originalname}`;
        const { url: fileUrl } = await storagePut(fileKey, buffer, mimetype);

        // 建立任務記錄
        const jobId = await createJob({
          userId: user.id,
          originalFilename: originalname,
          mimeType: mimetype,
          fileKey,
          fileUrl,
          fileSize: size,
          userTopics: userTopics || null,
          status: "pending",
          progress: 0,
        });

        // 非同步處理
        enqueueJob(jobId, buffer, mimetype, originalname);

        res.json({ jobId, message: "任務已建立，正在處理中" });
      } catch (err: any) {
        console.error("[Upload] Error:", err);
        res.status(500).json({ error: err.message || "上傳失敗" });
      }
    }
  );

  // 段落內容下載（inline 或 S3 重導向）
  app.get("/api/segment-content/:segmentId", async (req: any, res: any) => {
    try {
      const { COOKIE_NAME } = await import("../shared/const");
      const sessionCookie = req.cookies?.[COOKIE_NAME];
      if (!sessionCookie) return res.status(401).json({ error: "未登入" });

      const segmentId = parseInt(req.params.segmentId);
      const { getDb } = await import("./db");
      const { jobSegments, jobs } = await import("../drizzle/schema");
      const { eq } = await import("drizzle-orm");
      const db = await getDb();
      if (!db) return res.status(500).json({ error: "資料庫不可用" });

      const segs = await db.select().from(jobSegments).where(eq(jobSegments.id, segmentId)).limit(1);
      if (!segs[0]) return res.status(404).json({ error: "段落不存在" });

      const seg = segs[0];
      if (seg.contentInline) {
        return res.type("text/plain").send(seg.contentInline);
      }
      if (seg.contentUrl) {
        return res.redirect(seg.contentUrl);
      }
      return res.status(404).json({ error: "段落內容不存在" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 整個任務結果下載（JSON 格式）
  app.get("/api/jobs/:jobId/download", async (req: any, res: any) => {
    try {
      const jobId = parseInt(req.params.jobId);
      const format = req.query.format || "json";

      const { getDb } = await import("./db");
      const { jobs, jobSegments } = await import("../drizzle/schema");
      const { eq } = await import("drizzle-orm");
      const db = await getDb();
      if (!db) return res.status(500).json({ error: "資料庫不可用" });

      const jobRows = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
      if (!jobRows[0]) return res.status(404).json({ error: "任務不存在" });

      const segRows = await db.select().from(jobSegments).where(eq(jobSegments.jobId, jobId)).orderBy(jobSegments.order);

      if (format === "txt") {
        let output = `# ${jobRows[0].originalFilename}\n`;
        output += `# 處理時間：${jobRows[0].completedAt?.toISOString() || ""}\n\n`;
        for (const seg of segRows) {
          output += `${"=".repeat(60)}\n`;
          output += `【${seg.order}. ${seg.title}】\n`;
          output += `${"=".repeat(60)}\n\n`;
          output += `📋 摘要：${seg.summary || "（無摘要）"}\n\n`;
          output += `📄 內容：\n${seg.contentInline || "(內容儲存於雲端)"}\n\n`;
        }
        res.setHeader("Content-Disposition", `attachment; filename="result-${jobId}.txt"`);
        return res.type("text/plain").send(output);
      }

      // JSON 格式
      const result = {
        job: jobRows[0],
        segments: segRows.map((s) => ({
          order: s.order,
          title: s.title,
          summary: s.summary,
          content: s.contentInline || null,
          contentUrl: s.contentUrl || null,
          startLine: s.startLine,
          endLine: s.endLine,
          charCount: s.charCount,
        })),
      };
      res.setHeader("Content-Disposition", `attachment; filename="result-${jobId}.json"`);
      return res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });
}
