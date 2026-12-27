import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockLLM } = vi.hoisted(() => ({ mockLLM: vi.fn() }));
vi.mock("./_core/llm", () => ({ invokeLLM: mockLLM }));
import { analyzeAndSegment, estimateMinutes } from "./aiProcessor";
import { chunkText } from "./fileParser";

const progress = async () => {};
const maxChars = Math.floor(30 * 150 / 0.7);

async function expectPreserved(source: string) {
  const segments = await analyzeAndSegment(source, null, progress);
  expect(segments.length).toBeGreaterThan(0);
  expect(segments.map(s => s.content).join("\n")).toBe(source);
  const lines = source.split("\n");
  let nextLine = 1;
  for (const s of segments) {
    expect(s.startLine).toBe(nextLine);
    expect(s.endLine).toBeGreaterThanOrEqual(s.startLine);
    expect(s.content).toBe(lines.slice(s.startLine - 1, s.endLine).join("\n"));
    expect(s.charCount).toBe(s.content.length);
    expect(s.content.length).toBeLessThanOrEqual(maxChars);
    expect(s.estimatedMinutes).toBeLessThanOrEqual(30);
    nextLine = s.endLine + 1;
  }
  expect(nextLine).toBe(lines.length + 1);
  return segments;
}

beforeEach(() => {
  mockLLM.mockReset();
  mockLLM.mockImplementation(async (request: { response_format?: unknown }) => ({
    choices: [{ message: { content: request.response_format
      ? JSON.stringify({headline:"合成摘要",keyPoints:["測試"],decisions:[],keywords:["測試"]})
      : "合成標題" } }],
  }));
});

describe("source coverage contract through actual analyzeAndSegment", () => {
  it("preserves a transcript shorter than 50 characters", async () => {
    await expectPreserved("短句：這也是重要決策。");
  });
  it("preserves short headings and conclusions across boundaries", async () => {
    await expectPreserved("# First section\n" + "詳細原文。".repeat(25) + "\n# Conclusion\n決定。");
  });
  it("preserves leading/trailing spacing and blank lines", async () => {
    await expectPreserved("\n  " + "保留文字。".repeat(20) + "  \n\n\t ");
  });
  it("retains duplicate sentences, punctuation, and surrogate pairs", async () => {
    await expectPreserved("# 第一章\n" + "重複內容😀！  \n".repeat(12) + "# 結論\n同一句話。\n");
  });
  it("keeps newline separators and caps multiple long lines without sentence punctuation", async () => {
    await expectPreserved(Array.from({length: 5}, (_, i) => String(i) + "甲".repeat(1999)).join("\n"));
  });
  it("keeps an exact-limit line and blank separator without overflowing", async () => {
    const segments = await expectPreserved("甲".repeat(maxChars) + "\n短結尾");
    expect(segments.length).toBeGreaterThanOrEqual(2);
  });
  it("does not silently split an indivisible oversized line or send it to AI", async () => {
    await expect(analyzeAndSegment("甲".repeat(maxChars + 1), null, progress)).rejects.toThrow(/單行超過/);
    expect(mockLLM).not.toHaveBeenCalled();
  });
  it("rejects whitespace-only input before AI", async () => {
    await expect(analyzeAndSegment("  \n\t\n", null, progress)).rejects.toThrow(/沒有可分析/);
    expect(mockLLM).not.toHaveBeenCalled();
  });
  it("passes complete bounded segment to the summarizer, not a truncated source", async () => {
    const source = "甲".repeat(maxChars);
    const segments = await expectPreserved(source);
    expect(segments).toHaveLength(1);
    const req = mockLLM.mock.calls.find(([x]) => x.response_format)?.[0];
    expect(req.messages[1].content.endsWith(source)).toBe(true);
    expect(req.messages[1].content).not.toContain("內容已截斷");
    expect(estimateMinutes(source)).toBeLessThanOrEqual(30);
  });
});

describe("chunkText literal total coverage", () => {
  for (const [name, source] of [
    ["trailing newline", "a\nb\nc\n"],
    ["no trailing newline", "a\nb\nc"],
    ["trailing blank and tabs", "甲\n乙\n\n\t  "],
    ["long line no fictitious separator", "x".repeat(30)]
  ] as const) {
    it(name, () => {
      expect(chunkText(source, 3).join("")).toBe(source);
    });
  }
  it("rejects invalid max", () => {
    expect(() => chunkText("text", 0)).toThrow(RangeError);
  });
});

