import { invokeLLM } from "./_core/llm";
import { chunkText } from "./fileParser";

export interface TopicSegment {
  order: number;
  title: string;
  content: string;
  summary: string;
  startLine: number;
  endLine: number;
  charCount: number;
}

/**
 * 使用 LLM 分析文本，識別主題邊界並切割段落
 * 支援大型文件（分塊處理後合併）
 */
export async function analyzeAndSegment(
  text: string,
  userTopics: string | null | undefined,
  onProgress: (progress: number, message: string) => Promise<void>
): Promise<TopicSegment[]> {
  const lines = text.split("\n");
  const totalChars = text.length;

  await onProgress(10, "正在分析文本結構...");

  // 大型文件分塊處理
  const CHUNK_SIZE = 60000; // 每塊約 60K 字元
  const chunks = chunkText(text, CHUNK_SIZE);

  await onProgress(15, `文本已分為 ${chunks.length} 個區塊，開始主題識別...`);

  // Step 1: 識別主題邊界
  const allSegmentBoundaries: Array<{ title: string; startLine: number; endLine: number; content: string }> = [];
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

注意：
1. 行號從 ${globalLineOffset + 1} 開始
2. 根據語意和主題轉換來切割，不要切割得太細碎
3. 每個段落至少應有 5 行內容
4. 如果整個片段只有一個主題，就回傳一個段落`;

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
          allSegmentBoundaries.push({
            title: seg.title,
            startLine: seg.startLine,
            endLine: seg.endLine,
            content: seg.content,
          });
        }
      }
    } catch (err) {
      console.error(`[AI] Chunk ${i + 1} analysis failed:`, err);
      // 降級：將整個 chunk 作為一個段落
      allSegmentBoundaries.push({
        title: `段落 ${i + 1}`,
        startLine: globalLineOffset + 1,
        endLine: globalLineOffset + chunkLines.length,
        content: chunk,
      });
    }

    globalLineOffset += chunkLines.length;
  }

  await onProgress(55, `識別到 ${allSegmentBoundaries.length} 個主題段落，開始生成摘要...`);

  // Step 2: 為每個段落生成摘要
  const finalSegments: TopicSegment[] = [];

  for (let i = 0; i < allSegmentBoundaries.length; i++) {
    const seg = allSegmentBoundaries[i];
    const progressBase = 55 + Math.floor((i / allSegmentBoundaries.length) * 35);
    await onProgress(progressBase, `正在為第 ${i + 1}/${allSegmentBoundaries.length} 個段落生成摘要...`);

    let summary = "";
    try {
      // 截取摘要用的內容（最多 8000 字）
      const contentForSummary = seg.content.length > 8000
        ? seg.content.substring(0, 8000) + "\n...(內容已截斷)"
        : seg.content;

      const summaryResponse = await invokeLLM({
        messages: [
          {
            role: "system",
            content: "你是一個專業的會議摘要助手。請為以下會議逐字稿段落生成簡潔的重點摘要，包含主要討論內容、決議事項和行動項目（如有）。摘要應在 200 字以內。",
          },
          {
            role: "user",
            content: `主題：${seg.title}\n\n內容：\n${contentForSummary}`,
          },
        ],
      });
      summary = summaryResponse.choices[0]?.message?.content as string || "";
    } catch (err) {
      console.error(`[AI] Summary generation failed for segment ${i + 1}:`, err);
      summary = "（摘要生成失敗）";
    }

    finalSegments.push({
      order: i + 1,
      title: seg.title,
      content: seg.content,
      summary,
      startLine: seg.startLine,
      endLine: seg.endLine,
      charCount: seg.content.length,
    });
  }

  await onProgress(92, "正在儲存處理結果...");
  return finalSegments;
}
