import { storagePut } from "./storage";
import { parseFile } from "./fileParser";
import { analyzeAndSegment } from "./aiProcessor";
import {
  getJobById,
  updateJobStatus,
  updateJobProgress,
  createJobSegments,
  deleteSegmentsByJobId,
} from "./db";
import { notifyOwner } from "./_core/notification";
import { nanoid } from "nanoid";

// 全域任務佇列（in-memory，適合單進程部署）
const processingJobs = new Set<number>();

/**
 * 將任務加入處理佇列（非阻塞）
 */
export function enqueueJob(jobId: number, fileBuffer: Buffer, mimeType: string, filename: string): void {
  if (processingJobs.has(jobId)) return;
  processingJobs.add(jobId);
  // 非阻塞執行
  processJob(jobId, fileBuffer, mimeType, filename).catch((err) => {
    console.error(`[JobProcessor] Job ${jobId} failed with unhandled error:`, err);
  });
}

/**
 * 主要處理流程
 */
async function processJob(jobId: number, fileBuffer: Buffer, mimeType: string, filename: string): Promise<void> {
  const startTime = Date.now();
  const MAX_DURATION_MS = 9 * 60 * 1000; // 9 分鐘上限

  try {
    const job = await getJobById(jobId);
    if (!job) throw new Error(`Job ${jobId} not found`);

    await updateJobStatus(jobId, "processing", 5, "正在解析文件...");

    // Step 1: 解析文件
    let parseResult;
    try {
      parseResult = await parseFile(fileBuffer, mimeType, filename);
    } catch (err: any) {
      throw new Error(`文件解析失敗：${err.message}`);
    }

    await updateJobProgress(jobId, 8, `文件解析完成，共 ${parseResult.lineCount.toLocaleString()} 行`);

    // Step 2: 上傳原始文本到 S3
    const textKey = `transcripts/${jobId}-${nanoid(8)}-text.txt`;
    const { url: textUrl } = await storagePut(textKey, Buffer.from(parseResult.text, "utf-8"), "text/plain");

    // 超時檢查
    if (Date.now() - startTime > MAX_DURATION_MS) {
      throw new Error("處理超時（超過 9 分鐘）");
    }

    // Step 3: AI 主題分析與切割
    const onProgress = async (progress: number, message: string) => {
      await updateJobProgress(jobId, progress, message);
      if (Date.now() - startTime > MAX_DURATION_MS) {
        throw new Error("處理超時（超過 9 分鐘）");
      }
    };

    const segments = await analyzeAndSegment(parseResult.text, job.userTopics, onProgress);

    await updateJobProgress(jobId, 93, "正在儲存段落結果...");

    // Step 4: 儲存段落到 S3 和資料庫
    await deleteSegmentsByJobId(jobId);

    const segmentRecords = await Promise.all(
      segments.map(async (seg) => {
        // 長段落存 S3，短段落存 DB
        let contentInline: string | null = null;
        let contentKey: string | null = null;
        let contentUrl: string | null = null;

        if (seg.content.length <= 10000) {
          contentInline = seg.content;
        } else {
          const key = `segments/${jobId}-seg${seg.order}-${nanoid(6)}.txt`;
          const { url } = await storagePut(key, Buffer.from(seg.content, "utf-8"), "text/plain");
          contentKey = key;
          contentUrl = url;
        }

        return {
          jobId,
          order: seg.order,
          title: seg.title,
          contentInline,
          contentKey,
          contentUrl,
          summary: seg.summary,
          startLine: seg.startLine,
          endLine: seg.endLine,
          charCount: seg.charCount,
          estimatedMinutes: Math.round((seg as any).estimatedMinutes * 10) / 10,
          summaryStructured: (seg as any).summaryStructured || null,
        };
      })
    );

    await createJobSegments(segmentRecords);

    // Step 5: 更新任務狀態為完成
    await updateJobStatus(jobId, "completed", 100, "處理完成", {
      segmentCount: segments.length,
      detectedLanguage: "zh",
      fileKey: textKey,
      fileUrl: textUrl,
    });

    // Step 6: 發送通知
    const durationSec = Math.round((Date.now() - startTime) / 1000);
    try {
      await notifyOwner({
        title: `逐字稿處理完成：${filename}`,
        content: `任務 #${jobId} 已完成處理。\n共識別 ${segments.length} 個主題段落，耗時 ${durationSec} 秒。`,
      });
    } catch (notifyErr) {
      console.warn("[JobProcessor] Notification failed:", notifyErr);
    }

    console.log(`[JobProcessor] Job ${jobId} completed in ${durationSec}s, ${segments.length} segments`);
  } catch (err: any) {
    console.error(`[JobProcessor] Job ${jobId} failed:`, err);
    await updateJobStatus(jobId, "failed", 0, "處理失敗", {
      errorMessage: err.message || "未知錯誤",
    });
  } finally {
    processingJobs.delete(jobId);
  }
}
