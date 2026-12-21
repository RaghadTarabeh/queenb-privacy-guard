import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "./LanguageContext.jsx";

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    useState: vi.fn((initial) => [
      typeof initial === "function" ? initial() : initial,
      vi.fn(),
    ]),
    useEffect: vi.fn((effect) => effect()),
  };
});

describe("LanguageProvider storage resilience", () => {
  let storage;

  beforeEach(() => {
    storage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
    };

    vi.stubGlobal("localStorage", storage);

    vi.stubGlobal("document", {
      documentElement: {
        lang: "",
        dir: "",
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("defaults to English when no language is saved", () => {
    const result = LanguageProvider({ children: null });

    expect(result.props.value.language).toBe("en");
    expect(result.props.value.direction).toBe("ltr");
  });

  it.each(["en", "he", "ar"])(
    "loads saved language: %s",
    (language) => {
      storage.getItem.mockReturnValue(language);

      const result = LanguageProvider({ children: null });

      expect(result.props.value.language).toBe(language);
      expect(storage.setItem).toHaveBeenCalledWith(
        "language",
        language
      );
    }
  );

  it("falls back to English for an invalid saved language", () => {
    storage.getItem.mockReturnValue("invalid");

    const result = LanguageProvider({ children: null });

    expect(result.props.value.language).toBe("en");
  });

  it("handles blocked storage reads", () => {
    storage.getItem.mockImplementation(() => {
      throw new DOMException(
        "Storage blocked",
        "SecurityError"
      );
    });

    const result = LanguageProvider({ children: null });

    expect(result.props.value.language).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
  });

  it.each(["SecurityError", "QuotaExceededError"])(
    "updates language and direction despite %s",
    (errorName) => {
      storage.getItem.mockReturnValue("he");

      storage.setItem.mockImplementation(() => {
        throw new DOMException("Storage unavailable", errorName);
      });

      const result = LanguageProvider({ children: null });

      expect(result.props.value.language).toBe("he");
      expect(result.props.value.direction).toBe("rtl");
      expect(document.documentElement.lang).toBe("he");
      expect(document.documentElement.dir).toBe("rtl");
    }
  );

  it("handles completely inaccessible localStorage", () => {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException(
          "Access denied",
          "SecurityError"
        );
      },
    });

    const result = LanguageProvider({ children: null });

    expect(result.props.value.language).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
  });
});