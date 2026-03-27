import { invokeLLM } from "./_core/llm";
import { eq, and } from "drizzle-orm";
import { getDb } from "./db";
import { segmentTranslations, jobSegments } from "../drizzle/schema";
import { storagePut } from "./storage";
import { nanoid } from "nanoid";

/** 支援的語言列表 */
export const SUPPORTED_LANGUAGES = {
  "zh-TW": "繁體中文",
  en: "English",
  ja: "日本語",
  ko: "한국어",
  es: "Español",
  ms: "Bahasa Melayu",
  vi: "Tiếng Việt",
  id: "Bahasa Indonesia",
  fr: "Français",
} as const;

export type LangCode = keyof typeof SUPPORTED_LANGUAGES;

export function isValidLang(code: string): code is LangCode {
  return code in SUPPORTED_LANGUAGES;
}

/** 翻譯一段文本 */
async function translateText(
  text: string,
  targetLang: LangCode,
  context?: string
): Promise<string> {
  if (!text || text.trim().length === 0) return "";

  const langName = SUPPORTED_LANGUAGES[targetLang];
  const contextHint = context ? `\n翻譯上下文：${context}` : "";

  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `You are a professional translator. Translate the following text into ${langName} (${targetLang}).${contextHint}

Rules:
- Preserve the original meaning, tone, and style
- Keep proper nouns, brand names, and technical terms as-is or with appropriate localization
- Maintain paragraph structure and formatting
- Do NOT add explanations or notes
- Output ONLY the translated text`,
      },
      {
        role: "user",
        content: text,
      },
    ],
  });

  const result = response.choices[0]?.message?.content;
  return typeof result === "string" ? result.trim() : "";
}

/** 翻譯結構化摘要 JSON */
async function translateStructuredSummary(
  structuredJson: string,
  targetLang: LangCode
): Promise<string> {
  const langName = SUPPORTED_LANGUAGES[targetLang];

  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `You are a professional translator. Translate the following JSON structured summary into ${langName} (${targetLang}).

Rules:
- Translate all text values: headline, keyPoints items, decisions items, keywords items
- Keep the JSON structure exactly the same
- Keep proper nouns and technical terms appropriately localized
- Output ONLY valid JSON, no explanations`,
      },
      {
        role: "user",
        content: structuredJson,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "translated_summary",
        strict: true,
        schema: {
          type: "object",
          properties: {
            headline: { type: "string" },
            keyPoints: { type: "array", items: { type: "string" } },
            decisions: { type: "array", items: { type: "string" } },
            keywords: { type: "array", items: { type: "string" } },
          },
          required: ["headline", "keyPoints", "decisions", "keywords"],
          additionalProperties: false,
        },
      },
    },
  });

  const result = response.choices[0]?.message?.content;
  return typeof result === "string" ? result.trim() : structuredJson;
}

/** 檢查翻譯快取 */
export async function getCachedTranslation(
  segmentId: number,
  targetLang: LangCode
) {
  const db = await getDb();
  if (!db) return null;

  const results = await db
    .select()
    .from(segmentTranslations)
    .where(
      and(
        eq(segmentTranslations.segmentId, segmentId),
        eq(segmentTranslations.targetLang, targetLang)
      )
    )
    .limit(1);

  return results.length > 0 ? results[0] : null;
}

/** 翻譯單個段落（含快取） */
export async function translateSegment(
  segmentId: number,
  targetLang: LangCode
): Promise<{
  translatedTitle: string;
  translatedSummary: string;
  translatedSummaryStructured: string | null;
  translatedContent: string;
}> {
  // 1. 檢查快取
  const cached = await getCachedTranslation(segmentId, targetLang);
  if (cached) {
    let content = cached.translatedContentInline || "";
    if (!content && cached.translatedContentUrl) {
      // 從 S3 讀取
      try {
        const resp = await fetch(cached.translatedContentUrl);
        content = await resp.text();
      } catch {
        content = "";
      }
    }
    return {
      translatedTitle: cached.translatedTitle || "",
      translatedSummary: cached.translatedSummary || "",
      translatedSummaryStructured: cached.translatedSummaryStructured || null,
      translatedContent: content,
    };
  }

  // 2. 讀取原始段落
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const segments = await db
    .select()
    .from(jobSegments)
    .where(eq(jobSegments.id, segmentId))
    .limit(1);

  if (segments.length === 0) throw new Error("Segment not found");
  const segment = segments[0];

  // 取得原始內容
  let originalContent = segment.contentInline || "";
  if (!originalContent && segment.contentUrl) {
    try {
      const resp = await fetch(segment.contentUrl);
      originalContent = await resp.text();
    } catch {
      originalContent = "";
    }
  }

  // 3. 翻譯標題
  const translatedTitle = await translateText(
    segment.title,
    targetLang,
    "This is a section title from a transcript"
  );

  // 4. 翻譯摘要
  const translatedSummary = segment.summary
    ? await translateText(segment.summary, targetLang, "This is a summary")
    : "";

  // 5. 翻譯結構化摘要
  let translatedSummaryStructured: string | null = null;
  if (segment.summaryStructured) {
    try {
      translatedSummaryStructured = await translateStructuredSummary(
        segment.summaryStructured,
        targetLang
      );
    } catch {
      translatedSummaryStructured = null;
    }
  }

  // 6. 翻譯內容（分塊翻譯大段落）
  let translatedContent = "";
  if (originalContent) {
    const CHUNK_SIZE = 4000;
    if (originalContent.length <= CHUNK_SIZE) {
      translatedContent = await translateText(originalContent, targetLang);
    } else {
      // 分塊翻譯
      const chunks: string[] = [];
      const lines = originalContent.split("\n");
      let currentChunk = "";

      for (const line of lines) {
        if (currentChunk.length + line.length > CHUNK_SIZE && currentChunk.length > 0) {
          chunks.push(currentChunk);
          currentChunk = line;
        } else {
          currentChunk += (currentChunk ? "\n" : "") + line;
        }
      }
      if (currentChunk) chunks.push(currentChunk);

      const translatedChunks: string[] = [];
      for (const chunk of chunks) {
        const translated = await translateText(chunk, targetLang);
        translatedChunks.push(translated);
      }
      translatedContent = translatedChunks.join("\n");
    }
  }

  // 7. 儲存到快取
  const DB_INLINE_LIMIT = 50000;
  let contentInline: string | null = null;
  let contentUrl: string | null = null;
  let contentKey: string | null = null;

  if (translatedContent.length <= DB_INLINE_LIMIT) {
    contentInline = translatedContent;
  } else {
    const key = `translations/${segmentId}/${targetLang}-${nanoid(8)}.txt`;
    const result = await storagePut(key, translatedContent, "text/plain");
    contentUrl = result.url;
    contentKey = result.key;
  }

  await db.insert(segmentTranslations).values({
    segmentId,
    targetLang,
    translatedTitle,
    translatedSummary,
    translatedSummaryStructured,
    translatedContentInline: contentInline,
    translatedContentUrl: contentUrl,
    translatedContentKey: contentKey,
  });

  return {
    translatedTitle,
    translatedSummary,
    translatedSummaryStructured,
    translatedContent,
  };
}

/** 批量翻譯整個任務的所有段落 */
export async function translateJob(
  jobId: number,
  targetLang: LangCode,
  onProgress?: (current: number, total: number) => Promise<void>
): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const segments = await db
    .select()
    .from(jobSegments)
    .where(eq(jobSegments.jobId, jobId))
    .orderBy(jobSegments.order);

  for (let i = 0; i < segments.length; i++) {
    await translateSegment(segments[i].id, targetLang);
    if (onProgress) {
      await onProgress(i + 1, segments.length);
    }
  }
}
