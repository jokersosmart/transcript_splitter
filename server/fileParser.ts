import mammoth from "mammoth";
import * as pdfParseModule from "pdf-parse";
const pdfParse = (pdfParseModule as any).default ?? pdfParseModule;

export interface ParseResult {
  text: string;
  lineCount: number;
  charCount: number;
}

/**
 * 解析上傳的文件為純文本
 */
export async function parseFile(buffer: Buffer, mimeType: string, filename: string): Promise<ParseResult> {
  let text = "";

  if (mimeType === "text/plain" || filename.endsWith(".txt")) {
    text = buffer.toString("utf-8");
  } else if (
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    filename.endsWith(".docx")
  ) {
    const result = await mammoth.extractRawText({ buffer });
    text = result.value;
  } else if (mimeType === "application/pdf" || filename.endsWith(".pdf")) {
    const result = await pdfParse(buffer);
    text = result.text;
  } else {
    // 嘗試當作純文本處理
    text = buffer.toString("utf-8");
  }

  // 正規化換行
  text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = text.split("\n");

  return {
    text,
    lineCount: lines.length,
    charCount: text.length,
  };
}

/**
 * 將大型文本分塊，每塊約 maxChars 字元，以換行為分割點
 */
export function chunkText(text: string, maxChars: number = 80000): string[] {
  if (text.length <= maxChars) return [text];

  const chunks: string[] = [];
  const lines = text.split("\n");
  let current = "";
  let currentStart = 0;

  for (const line of lines) {
    if (current.length + line.length + 1 > maxChars && current.length > 0) {
      chunks.push(current);
      current = line + "\n";
    } else {
      current += line + "\n";
    }
  }
  if (current.trim()) chunks.push(current);
  return chunks;
}
