import { describe, expect, it } from "vitest";
import { SUPPORTED_LANGUAGES, isValidLang } from "./translator";

describe("translator", () => {
  describe("SUPPORTED_LANGUAGES", () => {
    it("should contain 9 languages", () => {
      const langs = Object.keys(SUPPORTED_LANGUAGES);
      expect(langs.length).toBe(9);
    });

    it("should include all required language codes", () => {
      const requiredCodes = ["zh-TW", "en", "ja", "ko", "es", "ms", "vi", "id", "fr"];
      for (const code of requiredCodes) {
        expect(SUPPORTED_LANGUAGES).toHaveProperty(code);
      }
    });

    it("should have non-empty display names", () => {
      for (const [code, name] of Object.entries(SUPPORTED_LANGUAGES)) {
        expect(name).toBeTruthy();
        expect(typeof name).toBe("string");
        expect(name.length).toBeGreaterThan(0);
      }
    });
  });

  describe("isValidLang", () => {
    it("should return true for valid language codes", () => {
      expect(isValidLang("zh-TW")).toBe(true);
      expect(isValidLang("en")).toBe(true);
      expect(isValidLang("ja")).toBe(true);
      expect(isValidLang("ko")).toBe(true);
      expect(isValidLang("es")).toBe(true);
      expect(isValidLang("ms")).toBe(true);
      expect(isValidLang("vi")).toBe(true);
      expect(isValidLang("id")).toBe(true);
      expect(isValidLang("fr")).toBe(true);
    });

    it("should return false for invalid language codes", () => {
      expect(isValidLang("de")).toBe(false);
      expect(isValidLang("pt")).toBe(false);
      expect(isValidLang("")).toBe(false);
      expect(isValidLang("unknown")).toBe(false);
      expect(isValidLang("zh-CN")).toBe(false);
    });
  });

  describe("language pairs", () => {
    it("should support all 72 translation pairs (9 languages x 8 targets)", () => {
      const codes = Object.keys(SUPPORTED_LANGUAGES);
      let pairCount = 0;
      for (const source of codes) {
        for (const target of codes) {
          if (source !== target) {
            expect(isValidLang(source)).toBe(true);
            expect(isValidLang(target)).toBe(true);
            pairCount++;
          }
        }
      }
      // 9 * 8 = 72 pairs
      expect(pairCount).toBe(72);
    });
  });
});
