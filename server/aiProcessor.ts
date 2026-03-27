import { invokeLLM } from "./_core/llm";
import { chunkText } from "./fileParser";

export interface TopicSegment {
  order: number;
  title: string;
  content: string;
  summary: string;
  /** 結構化摘要 JSON 字串（headline, keyPoints, decisions, keywords） */
  summaryStructured: string | null;
  startLine: number;
  endLine: number;
  charCount: number;
  /** 估算說話時長（分鐘） */
  estimatedMinutes: number;
}

/**
 * 說話速度估算：正常中文說話速度約 150 字/分鐘（含停頓）
 * 逐字稿通常包含大量換行、標點，實際有效字數約為總字數的 70%
 */
const CHARS_PER_MINUTE = 150;
const EFFECTIVE_RATIO = 0.7;

/** 最大段落說話時長（分鐘） */
const MAX_SEGMENT_MINUTES = 30;
/** 最大段落字數上限（30 分鐘 × 150 字/分 ÷ 0.7） */
const MAX_SEGMENT_CHARS = Math.floor((MAX_SEGMENT_MINUTES * CHARS_PER_MINUTE) / EFFECTIVE_RATIO); // ≈ 6428

export function estimateMinutes(text: string): number {
  const effectiveChars = text.length * EFFECTIVE_RATIO;
  return Math.round((effectiveChars / CHARS_PER_MINUTE) * 10) / 10;
}

/**
 * 若段落超過 30 分鐘，強制按字數切割為子段落
 */
function splitOversizedSegment(seg: {
  title: string;
  startLine: number;
  endLine: number;
  content: string;
}): Array<{ title: string; startLine: number; endLine: number; content: string }> {
  if (seg.content.length <= MAX_SEGMENT_CHARS) return [seg];

  const lines = seg.content.split("\n");
  const result: Array<{ title: string; startLine: number; endLine: number; content: string }> = [];
  let currentLines: string[] = [];
  let currentChars = 0;
  let partIndex = 1;
  let lineOffset = seg.startLine;

  for (const line of lines) {
    if (currentChars + line.length > MAX_SEGMENT_CHARS && currentLines.length > 0) {
      const content = currentLines.join("\n");
      result.push({
        title: `${seg.title}（第 ${partIndex} 部分）`,
        startLine: lineOffset,
        endLine: lineOffset + currentLines.length - 1,
        content,
      });
      lineOffset += currentLines.length;
      partIndex++;
      currentLines = [line];
      currentChars = line.length;
    } else {
      currentLines.push(line);
      currentChars += line.length + 1;
    }
  }

  if (currentLines.length > 0) {
    result.push({
      title: `${seg.title}（第 ${partIndex} 部分）`,
      startLine: lineOffset,
      endLine: lineOffset + currentLines.length - 1,
      content: currentLines.join("\n"),
    });
  }

  return result;
}

/**
 * 使用 LLM 分析文本，識別主題邊界並切割段落
 * 支援大型文件（分塊處理後合併）
 * 每段說話時長不超過 30 分鐘（約 4,500～6,500 字）
 */
export async function analyzeAndSegment(
  text: string,
  userTopics: string | null | undefined,
  onProgress: (progress: number, message: string) => Promise<void>
): Promise<TopicSegment[]> {
  await onProgress(10, "正在分析文本結構...");

  // 大型文件分塊處理
  const CHUNK_SIZE = 60000;
  const chunks = chunkText(text, CHUNK_SIZE);

  await onProgress(15, `文本已分為 ${chunks.length} 個區塊，開始主題識別...`);

  // Step 1: 識別主題邊界
  const rawBoundaries: Array<{ title: string; startLine: number; endLine: number; content: string }> = [];
  let globalLineOffset = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const chunkLines = chunk.split("\n");
    const progressBase = 15 + Math.floor((i / chunks.length) * 40);
    await onProgress(progressBase, `正在分析第 ${i + 1}/${chunks.length} 個區塊...`);

    const topicHint = userTopics
      ? `使用者指定的會議主題/議程如下，請優先依據這些主題進行切割：\n${userTopics}\n\n`
      : "";

    const systemPrompt = `你是一個專業的會議逐字稿分析助手。你的任務是識別逐字稿中的主題邊界並切割段落。
${topicHint}
請分析以下逐字稿片段，識別其中的主題轉換點，並以 JSON 格式回傳切割結果。
每個段落應包含：
- title: 主題標題（簡潔，不超過 50 字）
- startLine: 起始行號（從 ${globalLineOffset + 1} 開始計算）
- endLine: 結束行號
- content: 該段落的完整文本內容

切割原則：
1. 行號從 ${globalLineOffset + 1} 開始
2. 根據語意和主題轉換來切割，不要切割得太細碎
3. 每個段落至少應有 5 行內容
4. 每個段落的字數盡量控制在 ${MAX_SEGMENT_CHARS} 字以內（約 30 分鐘說話量），超過時請主動在適當語意斷點切割
5. 如果整個片段只有一個主題，就回傳一個段落`;

    const userPrompt = `請分析以下逐字稿片段並切割主題：\n\n${chunk}`;

    try {
      const response = await invokeLLM({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "topic_segments",
            strict: true,
            schema: {
              type: "object",
              properties: {
                segments: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      title: { type: "string" },
                      startLine: { type: "integer" },
                      endLine: { type: "integer" },
                      content: { type: "string" },
                    },
                    required: ["title", "startLine", "endLine", "content"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["segments"],
              additionalProperties: false,
            },
          },
        },
      });

      const content = response.choices[0]?.message?.content;
      if (content) {
        const parsed = JSON.parse(typeof content === "string" ? content : JSON.stringify(content));
        for (const seg of parsed.segments || []) {
          rawBoundaries.push({
            title: seg.title,
            startLine: seg.startLine,
            endLine: seg.endLine,
            content: seg.content,
          });
        }
      }
    } catch (err) {
      console.error(`[AI] Chunk ${i + 1} analysis failed:`, err);
      rawBoundaries.push({
        title: `段落 ${i + 1}`,
        startLine: globalLineOffset + 1,
        endLine: globalLineOffset + chunkLines.length,
        content: chunk,
      });
    }

    globalLineOffset += chunkLines.length;
  }

  // Step 1.5: 強制切割超過 30 分鐘的段落
  const allSegmentBoundaries: Array<{ title: string; startLine: number; endLine: number; content: string }> = [];
  for (const seg of rawBoundaries) {
    const subSegs = splitOversizedSegment(seg);
    allSegmentBoundaries.push(...subSegs);
  }

  await onProgress(55, `識別到 ${allSegmentBoundaries.length} 個主題段落，開始生成摘要...`);

  // Step 2: 為每個段落生成摘要
  const finalSegments: TopicSegment[] = [];

  for (let i = 0; i < allSegmentBoundaries.length; i++) {
    const seg = allSegmentBoundaries[i];
    const progressBase = 55 + Math.floor((i / allSegmentBoundaries.length) * 35);
    const estimatedMins = estimateMinutes(seg.content);
    await onProgress(progressBase, `正在為第 ${i + 1}/${allSegmentBoundaries.length} 個段落生成摘要（約 ${estimatedMins} 分鐘）...`);

    let summary = "";
    try {
      const contentForSummary = seg.content.length > 8000
        ? seg.content.substring(0, 8000) + "\n...(內容已截斷)"
        : seg.content;

      const summaryResponse = await invokeLLM({
        messages: [
          {
            role: "system",
            content: `你是一個專業的會議摘要助手。請為以下會議逃字稿段落生成結構化摘要。
輸出 JSON 格式，包含：
- headline: 一句話概括本段核心主題（20字以內）
- keyPoints: 主要討論重點，陣列，2-5項，每項不超過 40 字
- decisions: 決議事項或行動項目陣列（如沒有則為空陣列），每項不超過 40 字
- keywords: 本段最重要的 3-6 個關鍵詞或短語（陣列）`,
          },
          {
            role: "user",
            content: `主題：${seg.title}\n預估說話時長：約 ${estimatedMins} 分鐘\n\n內容：\n${contentForSummary}`,
          },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "segment_summary",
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
      const rawContent = summaryResponse.choices[0]?.message?.content;
      let structuredSummary: { headline: string; keyPoints: string[]; decisions: string[]; keywords: string[] } | null = null;
      try {
        structuredSummary = JSON.parse(typeof rawContent === "string" ? rawContent : JSON.stringify(rawContent));
      } catch {
        structuredSummary = null;
      }
      // 將結構化摘要轉為純文本供備用
      if (structuredSummary) {
        summary = [
          structuredSummary.headline,
          ...structuredSummary.keyPoints.map((p) => `・${p}`),
          ...structuredSummary.decisions.map((d) => `✓ ${d}`),
        ].join("\n");
        (seg as any).summaryStructured = JSON.stringify(structuredSummary);
      } else {
        summary = typeof rawContent === "string" ? rawContent : "";
      }
    } catch (err) {
      console.error(`[AI] Summary generation failed for segment ${i + 1}:`, err);
      summary = "（摘要生成失敗）";
    }

    finalSegments.push({
      order: i + 1,
      title: seg.title,
      content: seg.content,
      summary,
      summaryStructured: (seg as any).summaryStructured || null,
      startLine: seg.startLine,
      endLine: seg.endLine,
      charCount: seg.content.length,
      estimatedMinutes: estimateMinutes(seg.content),
    });
  }

  await onProgress(92, "正在儲存處理結果...");
  return finalSegments;
}
