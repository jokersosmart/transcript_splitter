import { describe, expect, it } from "vitest";
import { estimateMinutes } from "./aiProcessor";

// ─── estimateMinutes tests ────────────────────────────────────────────────────

describe("estimateMinutes", () => {
  it("returns 0 for empty string", () => {
    expect(estimateMinutes("")).toBe(0);
  });

  it("estimates correctly for 150-char text (≈ 0.7 min)", () => {
    const text = "A".repeat(150); // 150 chars × 0.7 = 105 effective → 105/150 = 0.7 min
    const result = estimateMinutes(text);
    expect(result).toBeCloseTo(0.7, 1);
  });

  it("estimates ~30 min for MAX_SEGMENT_CHARS text", () => {
    // MAX_SEGMENT_CHARS = floor(30 * 150 / 0.7) ≈ 6428
    const text = "A".repeat(6428);
    const result = estimateMinutes(text);
    // Should be close to 30 minutes
    expect(result).toBeGreaterThanOrEqual(28);
    expect(result).toBeLessThanOrEqual(32);
  });

  it("scales linearly with text length", () => {
    const short = estimateMinutes("A".repeat(1000));
    const long = estimateMinutes("A".repeat(2000));
    expect(long).toBeCloseTo(short * 2, 0);
  });

  it("handles Chinese text correctly", () => {
    const text = "這是一段中文文字測試".repeat(100); // 900 chars
    const result = estimateMinutes(text);
    expect(result).toBeGreaterThan(0);
    expect(result).toBeLessThan(10);
  });
});

// ─── Structured summary parsing tests ────────────────────────────────────────

describe("structured summary JSON parsing", () => {
  it("parses valid structured summary", () => {
    const json = JSON.stringify({
      headline: "產品路線圖討論",
      keyPoints: ["確認 Q2 功能優先級", "討論技術債清理計畫"],
      decisions: ["下週五前完成 PRD"],
      keywords: ["產品路線圖", "Q2", "技術債"],
    });

    const parsed = JSON.parse(json);
    expect(parsed.headline).toBe("產品路線圖討論");
    expect(parsed.keyPoints).toHaveLength(2);
    expect(parsed.decisions).toHaveLength(1);
    expect(parsed.keywords).toHaveLength(3);
  });

  it("handles empty decisions and keywords", () => {
    const json = JSON.stringify({
      headline: "開場介紹",
      keyPoints: ["介紹與會人員"],
      decisions: [],
      keywords: [],
    });

    const parsed = JSON.parse(json);
    expect(parsed.decisions).toHaveLength(0);
    expect(parsed.keywords).toHaveLength(0);
  });

  it("handles malformed JSON gracefully", () => {
    const malformed = "not valid json {{{";
    let result: any = null;
    try {
      result = JSON.parse(malformed);
    } catch {
      result = null;
    }
    expect(result).toBeNull();
  });
});

// ─── 30-minute split logic tests ─────────────────────────────────────────────

import { chunkText } from "./fileParser";

describe("30-minute segment enforcement", () => {
  it("chunkText splits text at line boundaries", () => {
    const lines = Array.from({ length: 50 }, (_, i) => `第${i + 1}行內容\n`);
    const text = lines.join("");
    const chunks = chunkText(text, 100);
    expect(chunks.length).toBeGreaterThan(1);
    // Each chunk should end with newline
    for (const chunk of chunks) {
      expect(chunk.endsWith("\n")).toBe(true);
    }
  });

  it("preserves all content when splitting", () => {
    const text = Array.from({ length: 200 }, (_, i) => `行${i}: 測試內容\n`).join("");
    const chunks = chunkText(text, 500);
    const reassembled = chunks.join("");
    expect(reassembled.trim()).toBe(text.trim());
  });
});
