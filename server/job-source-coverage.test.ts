import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  llm: vi.fn(), put: vi.fn(), get: vi.fn(), status: vi.fn(),
  progress: vi.fn(), create: vi.fn(), remove: vi.fn(), notify: vi.fn(),
}));
vi.mock("./_core/llm", () => ({ invokeLLM: mocks.llm }));
vi.mock("./storage", () => ({ storagePut: mocks.put }));
vi.mock("./db", () => ({
  getJobById: mocks.get, updateJobStatus: mocks.status,
  updateJobProgress: mocks.progress, createJobSegments: mocks.create,
  deleteSegmentsByJobId: mocks.remove,
}));
vi.mock("./_core/notification", () => ({ notifyOwner: mocks.notify }));
import { enqueueJob } from "./jobProcessor";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.get.mockResolvedValue({ userTopics: null });
  mocks.put.mockResolvedValue({ url: "https://example.invalid/synthetic.txt" });
  mocks.llm.mockImplementation(async (request: { response_format?: unknown }) => ({
    choices: [{ message: { content: request.response_format
      ? JSON.stringify({ headline: "合成摘要", keyPoints: ["測試"], decisions: [], keywords: ["測試"] })
      : "合成標題" } }],
  }));
});

describe("actual TXT job entrypoint with isolated persistence", () => {
  it("stores complete normalized text and exact inline range records", async () => {
    const raw = "短標題\r\n  合成資料😀。\r\n\r\n短結尾。  \r\n";
    const normalized = raw.replace(/\r\n/g, "\n");
    enqueueJob(101, Buffer.from(raw), "text/plain", "synthetic.txt");
    await vi.waitFor(() => expect(mocks.status).toHaveBeenCalledWith(
      101, "completed", 100, expect.any(String), expect.objectContaining({ segmentCount: expect.any(Number) })
    ));
    expect(mocks.put.mock.calls[0][1].toString("utf8")).toBe(normalized);
    const records = mocks.create.mock.calls[0][0] as {
      order: number; startLine: number; endLine: number; contentInline: string; charCount: number;
    }[];
    expect(records).not.toHaveLength(0);
    expect(records.map(r => r.contentInline).join("\n")).toBe(normalized);
    let next = 1;
    for (const r of records) {
      expect(r.startLine).toBe(next);
      expect(r.contentInline).toBe(normalized.split("\n").slice(r.startLine - 1, r.endLine).join("\n"));
      expect(r.charCount).toBe(r.contentInline.length);
      next = r.endLine + 1;
    }
    expect(next).toBe(normalized.split("\n").length + 1);
  });

  it("fails before replacing stored segments or invoking AI for oversized indivisible line", async () => {
    enqueueJob(102, Buffer.from("甲".repeat(6429)), "text/plain", "synthetic.txt");
    await vi.waitFor(() => expect(mocks.status).toHaveBeenCalledWith(
      102, "failed", 0, expect.any(String), expect.objectContaining({ errorMessage: expect.stringMatching(/單行超過/) })
    ));
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.llm).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });
});
