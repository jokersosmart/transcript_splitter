import { invokeLLM } from "./_core/llm";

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

/** 說話速度：中文約 150 字/分鐘，逐字稿有效字數約 70% */
const CHARS_PER_MINUTE = 150;
const EFFECTIVE_RATIO = 0.7;
const MAX_SEGMENT_MINUTES = 30;
const MAX_SEGMENT_CHARS = Math.floor((MAX_SEGMENT_MINUTES * CHARS_PER_MINUTE) / EFFECTIVE_RATIO); // ≈ 6428
const MIN_SEGMENT_CHARS = Math.floor((5 * CHARS_PER_MINUTE) / EFFECTIVE_RATIO); // ≈ 1071

export function estimateMinutes(text: string): number {
  const effectiveChars = text.length * EFFECTIVE_RATIO;
  return Math.round((effectiveChars / CHARS_PER_MINUTE) * 10) / 10;
}

// ─────────────────────────────────────────────
// TF-IDF 餘弦相似度（不依賴外部 API）
// ─────────────────────────────────────────────

/** 中文斷詞（簡單版：按字元 + 常見詞組） */
function tokenize(text: string): string[] {
  // 移除標點、數字、空白，保留中英文詞
  const cleaned = text.replace(/[\s\d，。！？、；：「」『』【】《》〈〉\(\)\[\],.!?;:'"()\-_]/g, " ");
  const tokens: string[] = [];

  // 英文詞
  const engWords = cleaned.match(/[a-zA-Z]{2,}/g) || [];
  tokens.push(...engWords.map((w) => w.toLowerCase()));

  // 中文：2-gram + 3-gram 切割
  const chinese = cleaned.replace(/[a-zA-Z\s]/g, "");
  for (let i = 0; i < chinese.length - 1; i++) {
    tokens.push(chinese.slice(i, i + 2));
    if (i < chinese.length - 2) tokens.push(chinese.slice(i, i + 3));
  }

  return tokens;
}

/** 建立 TF 向量 */
function buildTF(tokens: string[]): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokens) {
    tf.set(t, (tf.get(t) || 0) + 1);
  }
  const total = tokens.length || 1;
  tf.forEach((v, k) => tf.set(k, v / total));
  return tf;
}

/** 餘弦相似度 */
function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  a.forEach((va, k) => {
    const vb = b.get(k) || 0;
    dot += va * vb;
    normA += va * va;
  });
  b.forEach((vb) => {
    normB += vb * vb;
  });

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

// ─────────────────────────────────────────────
// 結構標記偵測
// ─────────────────────────────────────────────

function detectStructuralMarkers(lines: string[]): Set<number> {
  const markers = new Set<number>();
  const patterns = [
    /^#{1,4}\s+.{2,}/,
    /^Day\s*\d+[：:]/i,
    /^第[一二三四五六七八九十百\d]+[天章節部分課]/,
    /^[【\[（(]\s*\d+\s*[】\]）)]/,
    /^\d+[.、。]\s*[^\d]/,
    /^={3,}/,
    /^-{3,}/,
    /^(課程|單元|主題|議題|討論|報告|介紹|說明|總結|結論|回顧|環節|議程)[：:]/,
    /^(Summary|Notes|Transcript|Introduction|Conclusion|Agenda)$/i,
    /^[一二三四五六七八九十][、.：:]/,
  ];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.length < 2) continue;
    for (const p of patterns) {
      if (p.test(line)) {
        markers.add(i);
        break;
      }
    }
  }
  return markers;
}

// ─────────────────────────────────────────────
// 語義相似度話題漂移偵測
// ─────────────────────────────────────────────

interface WindowInfo {
  startLine: number;
  endLine: number;
  content: string;
  tf: Map<string, number>;
}

/**
 * 將文本切成滑動窗口，計算相鄰窗口的語義相似度
 * 找出相似度驟降的位置作為主題邊界
 */
function detectTopicBoundariesBySimilarity(
  lines: string[],
  windowSize: number = 20,
  stepSize: number = 10
): number[] {
  if (lines.length < windowSize * 2) {
    return [0]; // 文本太短，不切割
  }

  // 建立滑動窗口
  const windows: WindowInfo[] = [];
  for (let i = 0; i <= lines.length - windowSize; i += stepSize) {
    const end = Math.min(i + windowSize, lines.length);
    const content = lines.slice(i, end).join("\n");
    const tokens = tokenize(content);
    windows.push({
      startLine: i,
      endLine: end - 1,
      content,
      tf: buildTF(tokens),
    });
  }

  if (windows.length < 2) return [0];

  // 計算相鄰窗口相似度
  const similarities: number[] = [];
  for (let i = 0; i < windows.length - 1; i++) {
    similarities.push(cosineSimilarity(windows[i].tf, windows[i + 1].tf));
  }

  // Z-score 異常值偵測：找出相似度驟降點
  const mean = similarities.reduce((a, b) => a + b, 0) / similarities.length;
  const std = Math.sqrt(
    similarities.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / similarities.length
  );

  // 相似度低於 mean - 1.0*std 視為主題切換（可調整閾值）
  const threshold = mean - 1.0 * std;
  const boundaryWindowIndices: number[] = [];

  for (let i = 0; i < similarities.length; i++) {
    if (similarities[i] < threshold) {
      // 取後一個窗口的起始行作為邊界
      boundaryWindowIndices.push(windows[i + 1].startLine);
    }
  }

  // 去重並排序
  const dedupedSet = new Set([0, ...boundaryWindowIndices]);
  const boundaries = Array.from(dedupedSet.values()).sort((a, b) => a - b);
  return boundaries;
}

// ─────────────────────────────────────────────
// 段落操作
// ─────────────────────────────────────────────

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

  const flush = () => {
    if (!currentLines.length) return;
    result.push({
      title: `${seg.title}（第 ${partIndex++} 部分）`,
      startLine: lineOffset,
      endLine: lineOffset + currentLines.length - 1,
      content: currentLines.join("\n"),
    });
    lineOffset += currentLines.length;
    currentLines = [];
    currentChars = 0;
  };

  for (const line of lines) {
    // Existing stored ranges are line-based. Splitting within an individual line
    // would invent ambiguous ranges; fail rather than silently exceed the limit.
    if (line.length > MAX_SEGMENT_CHARS) {
      throw new Error("單行超過 30 分鐘估算上限，無法保留精確行號；請保留原稿，另提供已在適當位置換行的副本");
    }
    const nextChars = currentChars + (currentLines.length ? 1 : 0) + line.length;
    if (currentLines.length && nextChars > MAX_SEGMENT_CHARS) flush();
    currentChars += (currentLines.length ? 1 : 0) + line.length;
    currentLines.push(line);
  }
  flush();
  return result;
}

function verifySourceCoverage(
  lines: string[],
  segments: Array<{ startLine: number; endLine: number; content: string }>
): void {
  let nextLine = 1;
  for (const segment of segments) {
    if (
      segment.startLine !== nextLine ||
      segment.endLine < segment.startLine ||
      segment.endLine > lines.length ||
      segment.content !== lines.slice(segment.startLine - 1, segment.endLine).join("\n") ||
      segment.content.length > MAX_SEGMENT_CHARS
    ) {
      throw new Error("逐字稿切割驗證失敗：來源行號或文字不一致");
    }
    nextLine = segment.endLine + 1;
  }
  if (nextLine !== lines.length + 1) {
    throw new Error("逐字稿切割驗證失敗：來源行未完整保留");
  }
}

function mergeShortSegments(
  segments: Array<{ title: string; startLine: number; endLine: number; content: string }>
): Array<{ title: string; startLine: number; endLine: number; content: string }> {
  if (segments.length <= 1) return segments;
  const result: typeof segments = [];

  for (const seg of segments) {
    if (seg.content.length < MIN_SEGMENT_CHARS && result.length > 0) {
      const prev = result[result.length - 1];
      const combined = prev.content + "\n" + seg.content;
      if (combined.length <= MAX_SEGMENT_CHARS) {
        result[result.length - 1] = {
          title: prev.title,
          startLine: prev.startLine,
          endLine: seg.endLine,
          content: combined,
        };
        continue;
      }
    }
    result.push(seg);
  }
  return result;
}

// ─────────────────────────────────────────────
// AI 為段落命名
// ─────────────────────────────────────────────

async function nameSegment(
  content: string,
  order: number,
  userTopics: string | null | undefined
): Promise<string> {
  const sample = content.length > 2000 ? content.substring(0, 2000) + "..." : content;
  const topicHint = userTopics
    ? `\n使用者提供的主題/議程參考：${userTopics}`
    : "";

  try {
    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content: `你是一個專業的逐字稿分析助手。請根據以下逐字稿片段，給這個段落取一個簡潔的主題標題（15字以內）。${topicHint}
只回傳標題文字，不要加任何前綴或說明。`,
        },
        {
          role: "user",
          content: `段落 ${order} 內容（前2000字）：\n${sample}`,
        },
      ],
    });
    const title = response.choices[0]?.message?.content;
    return typeof title === "string" && title.trim().length > 0
      ? title.trim().substring(0, 30)
      : `段落 ${order}`;
  } catch {
    return `段落 ${order}`;
  }
}

// ─────────────────────────────────────────────
// 主函數
// ─────────────────────────────────────────────

/**
 * 語義相似度話題漂移偵測切割
 * 適用於：會議記錄、線上課程、連續錄音、商業談判、活動主持等所有類型逐字稿
 *
 * 流程：
 * 1. 偵測結構標記（章節標題等）→ 強制切割點
 * 2. 滑動窗口 TF-IDF 相似度計算 → 語義邊界偵測
 * 3. 合併結構標記 + 語義邊界 → 最終切割點
 * 4. 合併過短段落 → 切割過長段落
 * 5. AI 為每段命名 + 生成結構化摘要
 */
export async function analyzeAndSegment(
  text: string,
  userTopics: string | null | undefined,
  onProgress: (progress: number, message: string) => Promise<void>
): Promise<TopicSegment[]> {
  await onProgress(10, "正在預處理文本...");

  if (!text.trim()) throw new Error("逐字稿沒有可分析的文字");
  const allLines = text.split("\n");
  const totalLines = allLines.length;

  // Step 1: 偵測結構標記
  const structuralMarkers = detectStructuralMarkers(allLines);
  await onProgress(15, `偵測到 ${structuralMarkers.size} 個結構標記，開始語義相似度分析...`);

  // Step 2: 語義相似度話題漂移偵測
  // 根據文本長度調整窗口大小
  const windowSize = totalLines > 500 ? 25 : totalLines > 200 ? 20 : 15;
  const stepSize = Math.floor(windowSize / 2);

  await onProgress(20, `正在計算語義相似度（窗口大小 ${windowSize} 行，步長 ${stepSize} 行）...`);

  const semanticBoundaries = detectTopicBoundariesBySimilarity(allLines, windowSize, stepSize);

  // Step 3: 合併結構標記 + 語義邊界
  const allBoundaryLines = new Set<number>(
    [...semanticBoundaries, ...Array.from(structuralMarkers)]
  );

  // 若使用者有指定主題，也嘗試在提到主題關鍵詞的位置加入邊界
  if (userTopics) {
    const topicKeywords = userTopics
      .split(/[\n,，、;；]/)
      .map((t) => t.trim())
      .filter((t) => t.length > 1);

    for (let i = 0; i < allLines.length; i++) {
      const line = allLines[i].toLowerCase();
      for (const kw of topicKeywords) {
        if (line.includes(kw.toLowerCase())) {
          allBoundaryLines.add(i);
          break;
        }
      }
    }
  }

  const sortedBoundaries = Array.from(allBoundaryLines.values()).sort((a, b) => a - b);

  await onProgress(35, `語義分析完成，識別到 ${sortedBoundaries.length} 個候選邊界，正在提取段落...`);

  // Step 4: 根據邊界提取段落內容
  const rawSegments: Array<{ title: string; startLine: number; endLine: number; content: string }> = [];

  for (let i = 0; i < sortedBoundaries.length; i++) {
    const start = sortedBoundaries[i];
    const end = i + 1 < sortedBoundaries.length ? sortedBoundaries[i + 1] - 1 : totalLines - 1;
    const segLines = allLines.slice(start, end + 1);
    const content = segLines.join("\n");

    // A short boundary may contain a heading, question or concluding decision.
    // Keep every line; merge small slices later without discarding their content.
    rawSegments.push({
      title: `段落 ${rawSegments.length + 1}`,
      startLine: start + 1,
      endLine: end + 1,
      content,
    });
  }

  await onProgress(40, `提取到 ${rawSegments.length} 個原始段落，正在合併過短段落...`);

  // Step 5: 合併過短段落
  const mergedSegments = mergeShortSegments(rawSegments);

  await onProgress(45, `合併後共 ${mergedSegments.length} 個段落，正在切割過長段落...`);

  // Step 6: 切割超過 30 分鐘的段落
  const finalBoundaries: typeof rawSegments = [];
  for (const seg of mergedSegments) {
    finalBoundaries.push(...splitOversizedSegment(seg));
  }

  verifySourceCoverage(allLines, finalBoundaries);

  await onProgress(50, `最終共 ${finalBoundaries.length} 個段落，開始 AI 命名與摘要生成...`);

  // Step 7: AI 為每段命名 + 生成結構化摘要
  const finalSegments: TopicSegment[] = [];

  for (let i = 0; i < finalBoundaries.length; i++) {
    const seg = finalBoundaries[i];
    const progressBase = 50 + Math.floor((i / finalBoundaries.length) * 40);
    const estimatedMins = estimateMinutes(seg.content);
    if (!seg.content.trim()) {
      finalSegments.push({
        order: i + 1,
        title: "空白行（保留原文）",
        content: seg.content,
        summary: "",
        summaryStructured: null,
        startLine: seg.startLine,
        endLine: seg.endLine,
        charCount: seg.content.length,
        estimatedMinutes: estimatedMins,
      });
      continue;
    }

    // 7a: 命名
    await onProgress(progressBase, `正在為第 ${i + 1}/${finalBoundaries.length} 段命名...`);
    const title = await nameSegment(seg.content, i + 1, userTopics);

    // 7b: 生成結構化摘要
    await onProgress(
      progressBase + 1,
      `正在為「${title.substring(0, 15)}」生成摘要（約 ${estimatedMins.toFixed(0)} 分鐘）...`
    );

    let summary = "";
    let summaryStructured: string | null = null;

    try {
      const contentForSummary = seg.content;

      const summaryResponse = await invokeLLM({
        messages: [
          {
            role: "system",
            content: `你是一個專業的逐字稿摘要助手。請為以下段落生成結構化摘要，幫助聽眾記憶、理解與複習。
適用場景包括：會議記錄、線上課程、商業談判、活動主持等各類逐字稿。

輸出 JSON 格式：
- headline: 一句話概括本段核心主題（20字以內，具體有力）
- keyPoints: 主要討論重點（陣列，2-5項，每項不超過 40 字，具體可操作）
- decisions: 決議事項、行動項目或重要結論（陣列，無則空陣列，每項不超過 40 字）
- keywords: 最重要的 3-6 個關鍵詞（陣列，選擇最能幫助記憶的詞）`,
          },
          {
            role: "user",
            content: `主題：${title}\n預估說話時長：約 ${estimatedMins.toFixed(0)} 分鐘\n\n內容：\n${contentForSummary}`,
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
      let parsed: { headline: string; keyPoints: string[]; decisions: string[]; keywords: string[] } | null = null;
      try {
        parsed = JSON.parse(typeof rawContent === "string" ? rawContent : JSON.stringify(rawContent));
      } catch {
        parsed = null;
      }

      if (parsed) {
        summary = [
          parsed.headline,
          ...parsed.keyPoints.map((p) => `・${p}`),
          ...parsed.decisions.map((d) => `✓ ${d}`),
        ].join("\n");
        summaryStructured = JSON.stringify(parsed);
      } else {
        summary = typeof rawContent === "string" ? rawContent : "";
      }
    } catch (err) {
      console.error(`[AI] Summary generation failed for segment ${i + 1}:`, err);
      summary = "（摘要生成失敗）";
    }

    finalSegments.push({
      order: i + 1,
      title,
      content: seg.content,
      summary,
      summaryStructured,
      startLine: seg.startLine,
      endLine: seg.endLine,
      charCount: seg.content.length,
      estimatedMinutes: estimateMinutes(seg.content),
    });
  }

  await onProgress(92, "正在儲存處理結果...");
  return finalSegments;
}
