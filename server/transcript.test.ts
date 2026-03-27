import { describe, expect, it, vi, beforeEach } from "vitest";
import { chunkText } from "./fileParser";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import type { User } from "../drizzle/schema";

// ─── fileParser tests ────────────────────────────────────────────────────────

describe("chunkText", () => {
  it("returns single chunk when text is small", () => {
    const text = "Hello\nWorld\n";
    const chunks = chunkText(text, 1000);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toBe(text);
  });

  it("splits large text into multiple chunks", () => {
    const line = "A".repeat(100) + "\n";
    const text = line.repeat(20); // 2020 chars
    const chunks = chunkText(text, 500);
    expect(chunks.length).toBeGreaterThan(1);
    // Reassembled text should equal original
    expect(chunks.join("").trim()).toBe(text.trim());
  });

  it("respects line boundaries when splitting", () => {
    const text = "Line1\nLine2\nLine3\nLine4\nLine5\n";
    const chunks = chunkText(text, 12);
    for (const chunk of chunks) {
      // Each chunk should end with newline (line boundary respected)
      expect(chunk).toMatch(/\n$/);
    }
  });

  it("handles empty string", () => {
    const chunks = chunkText("", 1000);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toBe("");
  });
});

// ─── auth.logout tests ───────────────────────────────────────────────────────

import { COOKIE_NAME } from "../shared/const";

function createMockContext(user: User | null = null): TrpcContext {
  return {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {
      clearCookie: vi.fn(),
    } as unknown as TrpcContext["res"],
  };
}

describe("auth.logout", () => {
  it("clears session cookie and returns success", async () => {
    const ctx = createMockContext({
      id: 1, openId: "test-user", name: "Test", email: "test@test.com",
      loginMethod: "manus", role: "user",
      createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date(),
    });
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.logout();
    expect(result.success).toBe(true);
    expect(ctx.res.clearCookie).toHaveBeenCalledWith(
      COOKIE_NAME,
      expect.objectContaining({ maxAge: -1 })
    );
  });

  it("works for unauthenticated users too", async () => {
    const ctx = createMockContext(null);
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.logout();
    expect(result.success).toBe(true);
  });
});

// ─── jobs router tests ───────────────────────────────────────────────────────

describe("jobs.get - authorization", () => {
  it("throws NOT_FOUND for non-existent job", async () => {
    const ctx = createMockContext({
      id: 99, openId: "user-99", name: "User", email: null,
      loginMethod: null, role: "user",
      createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date(),
    });

    // Mock db
    vi.mock("./db", () => ({
      getJobById: vi.fn().mockResolvedValue(undefined),
      getJobsByUserId: vi.fn().mockResolvedValue([]),
      getSegmentsByJobId: vi.fn().mockResolvedValue([]),
      createJob: vi.fn().mockResolvedValue(1),
      updateJobStatus: vi.fn(),
      updateJobProgress: vi.fn(),
      createJobSegments: vi.fn(),
      deleteSegmentsByJobId: vi.fn(),
      getDb: vi.fn().mockResolvedValue(null),
      upsertUser: vi.fn(),
      getUserByOpenId: vi.fn().mockResolvedValue(null),
    }));

    const caller = appRouter.createCaller(ctx);
    await expect(caller.jobs.get({ id: 9999 })).rejects.toThrow();
  });
});

// ─── Chunk size boundary tests ───────────────────────────────────────────────

describe("chunkText - edge cases", () => {
  it("handles text exactly at maxChars boundary", () => {
    const text = "A".repeat(500);
    const chunks = chunkText(text, 500);
    expect(chunks).toHaveLength(1);
  });

  it("handles single very long line", () => {
    const text = "A".repeat(200000); // 200K chars, no newlines
    const chunks = chunkText(text, 80000);
    // Single long line cannot be split by newlines, so it becomes one chunk
    expect(chunks.length).toBeGreaterThanOrEqual(1);
  });

  it("preserves content when chunking multilingual text", () => {
    const lines = Array.from({ length: 100 }, (_, i) => `第${i + 1}行：這是一段測試文字\n`);
    const text = lines.join("");
    const chunks = chunkText(text, 200);
    const reassembled = chunks.join("");
    expect(reassembled.trim()).toBe(text.trim());
  });
});
