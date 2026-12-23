import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildReport, getAllowedFindingTypes } from "../../../server/src/services/riskService.js";
import { appText, appTranslations, errorText, findingAdvice, findingLabel, messages, SCAN_FAILED } from "./appTranslations.js";
import { advisorTranslations } from "./advisorTranslations.js";
import { countText, historyTranslations } from "./historyTranslations.js";
import { uiTranslations } from "./uiTranslations.js";

const HEBREW = /[\u0590-\u05FF]/;
const ARABIC = /[\u0600-\u06FF]/;
const ENGLISH = /[A-Za-z]+/g;
const ALLOWED = new Set(["AI", "OpenAI", "GPS", "QR", "HEIC", "JPEG", "PNG", "MB"]);
const englishWords = (text) => (text.replace(/\{\w+\}/g, "").match(ENGLISH) ?? []).filter((w) => !ALLOWED.has(w));

function strings(value, path = "") {
  return typeof value === "string" ? [[path, value]]
    : Object.entries(value).flatMap(([key, inner]) => strings(inner, `${path}.${key}`));
}

// Every sentence the server can really send, from the server's own code.
const metadata = { gps: null, device: null, peopleDetection: { face: "ok", person: "ok" } };
const box = (x) => ({ x, y: 0.1, width: 0.1, height: 0.1 });
const reports = [
  ...getAllowedFindingTypes().map((type) => buildReport({ metadata, aiFindings: [{ type, box: box(0.1) }] })),
  buildReport({ metadata, aiFindings: [{ type: "screen", suggested: true, box: box(0.1) }] }),
  buildReport({ metadata: { ...metadata, gps: { lat: 1, lng: 1 }, device: "x" }, aiFindings: [] }),
  buildReport({ metadata, aiFindings: [{ type: "face", box: box(0.1) }, { type: "face", box: box(0.7) }] }),
  buildReport({ metadata, aiFindings: [
    { type: "face", box: { x: 0.4, y: 0.12, width: 0.1, height: 0.1 } },
    { type: "person", box: { x: 0.3, y: 0.1, width: 0.3, height: 0.8 } },
  ] }),
];
const findings = reports.flatMap((report) => report.findings);

describe("Hebrew words", () => {
  it.each([["app", appTranslations], ["editor and settings", uiTranslations], ["advisor", advisorTranslations]])(
    "has every %s sentence, without leftover English", (_name, all) => {
      const english = new Map(strings(all.en));
      const hebrew = new Map(strings(all.he));
      expect([...hebrew.keys()].sort()).toEqual([...english.keys()].sort());
      for (const [key, text] of hebrew) {
        expect(text, key).toMatch(HEBREW);
        expect(englishWords(text), key).toEqual([]);
        expect(text.match(/\{\w+\}/g) ?? [], key).toEqual(english.get(key).match(/\{\w+\}/g) ?? []);
      }
    });

  it("translates every finding the server can send", () => {
    expect(getAllowedFindingTypes().length).toBeGreaterThan(20);
    for (const { label, tip, type } of findings) {
      expect(findingLabel("he", { type, label }), label).toMatch(HEBREW);
      expect(englishWords(findingLabel("he", { type, label })), label).toEqual([]);
      if (!tip) continue;
      expect(findingAdvice("he", tip), tip).toMatch(HEBREW);
      expect(findingAdvice("he", tip), tip).not.toBe(appText("he").unknownAdvice);
    }
    // The advice for several people, and for a person around a face, is covered too.
    const tips = findings.map((f) => f.tip);
    expect(tips).toContain("This area may contain conversations or personal details. Cover it if it should stay private.");
    expect(tips).toContain("You can also hide this larger area.");
    expect(tips).toContain("People may be visible. Check permission before sharing or consider blurring faces.");
  });

  it("keeps different advice different", () => {
    const tips = [...new Set(findings.map((f) => f.tip).filter(Boolean))];
    expect(new Set(tips.map((tip) => findingAdvice("he", tip))).size).toBe(tips.length);
  });

  it("describes the phone model as information in the file, not as a phone in the photo", () => {
    const device = findings.find((f) => f.type === "device");
    expect(findingLabel("he", device)).toBe("דגם הטלפון ששמור בקובץ התמונה");
  });

  it("translates every scan error", () => {
    const source = readFileSync(new URL("../api/scanApi.js", import.meta.url), "utf8");
    const scan = source.slice(source.indexOf("export async function scanImage"));
    const errors = [...scan.matchAll(/(?:ScanError\(|TOO_SLOW = )"([^"\n]+)"/g)].map((match) => match[1]);
    expect(errors.length).toBeGreaterThanOrEqual(6);
    for (const message of errors) {
      expect(errorText("he", message), message).toMatch(HEBREW);
      if (message !== SCAN_FAILED) {
        expect(errorText("he", message), message).not.toBe(errorText("he", SCAN_FAILED));
      }
    }
  });
});

describe("unknown messages", () => {
  const secret = "052-1234567 leaked";
  it("never shows an unknown server sentence in Hebrew", () => {
    expect(findingLabel("he", { type: "phone", label: secret })).toBe("מספר טלפון");
    expect(findingLabel("he", { type: "new_type", label: secret })).toBe(appText("he").unknownFinding);
    expect(findingLabel("he", { type: "constructor", label: "constructor" })).toBe(appText("he").unknownFinding);
    expect(findingAdvice("he", secret)).toBe(appText("he").unknownAdvice);
    expect(errorText("he", secret)).toBe(errorText("he", SCAN_FAILED));
  });
  it("keeps an empty advice empty", () => expect(findingAdvice("he", "")).toBe(""));
});

it("keeps the server's sentences as they were in English", () => {
  for (const { label, tip, type } of findings) {
    expect(findingLabel("en", { type, label })).toBe(label);
    expect(findingAdvice("en", tip)).toBe(tip);
  }
  expect(errorText("en", SCAN_FAILED)).toBe(SCAN_FAILED);
  expect(appText("en")).toBe(appTranslations.en);
  expect(appText("fr")).toBe(appTranslations.en);
});

describe("Arabic words", () => {
  // Arabic needs more plural forms than the other languages, so those are checked on their own.
  const sentences = (all) => strings(all).filter(([key]) => !key.startsWith(".findingCount"));

  it.each([["app", appTranslations], ["editor and settings", uiTranslations], ["advisor", advisorTranslations],
    ["history", historyTranslations]])(
    "has every %s sentence, without leftover English", (_name, all) => {
      const english = new Map(sentences(all.en));
      const arabic = new Map(sentences(all.ar));
      expect([...arabic.keys()].sort()).toEqual([...english.keys()].sort());
      expect([...arabic.keys()].sort()).toEqual(sentences(all.he).map(([key]) => key).sort());
      for (const [key, text] of arabic) {
        expect(text, key).toMatch(ARABIC);
        expect(text, key).not.toMatch(HEBREW);
        expect(englishWords(text), key).toEqual([]);
        expect(text.match(/\{\w+\}/g) ?? [], key).toEqual(english.get(key).match(/\{\w+\}/g) ?? []);
      }
    });

  it("translates every finding the server can send", () => {
    for (const { label, tip, type } of findings) {
      const name = findingLabel("ar", { type, label });
      expect(name, label).toMatch(ARABIC);
      expect(englishWords(name), label).toEqual([]);
      if (!tip) continue;
      expect(findingAdvice("ar", tip), tip).toMatch(ARABIC);
      expect(englishWords(findingAdvice("ar", tip)), tip).toEqual([]);
      if (type !== "other") expect(findingAdvice("ar", tip), tip).not.toBe(appText("ar").unknownAdvice);
    }
    const tips = [...new Set(findings.map((f) => f.tip).filter(Boolean))];
    expect(new Set(tips.map((tip) => findingAdvice("ar", tip))).size).toBe(tips.length);
  });

  it("covers every server message that Hebrew covers", () => {
    for (const message of Object.keys(messages.he)) expect(messages.ar[message], message).toMatch(ARABIC);
    for (const [message, text] of Object.entries(messages.ar)) expect(englishWords(text), message).toEqual([]);
  });

  it("describes device information as saved in the file, not as a device in the photo", () => {
    const device = findings.find((f) => f.type === "device");
    expect(findingLabel("ar", device)).toBe("معلومات الجهاز المحفوظة في الصورة");
    expect(historyTranslations.ar.types.device).toBe("معلومات الجهاز المحفوظة في الصورة");
  });

  it("keeps a possible screen different from a confirmed one", () => {
    const possible = findingLabel("ar", { type: "screen", label: "Possible screen" });
    expect(possible).toBe("شاشة محتملة");
    expect(possible).not.toBe(findingLabel("ar", { type: "screen", label: "Information on a screen" }));
    expect(findingAdvice("ar", "This area may contain conversations or personal details. Cover it if it should stay private."))
      .not.toBe(appText("ar").unknownAdvice);
  });

  it("translates every scan error", () => {
    const source = readFileSync(new URL("../api/scanApi.js", import.meta.url), "utf8");
    const scan = source.slice(source.indexOf("export async function scanImage"));
    const errors = [...scan.matchAll(/(?:ScanError\(|TOO_SLOW = )"([^"\n]+)"/g)].map((match) => match[1]);
    expect(errors.length).toBeGreaterThanOrEqual(6);
    for (const message of errors) {
      expect(errorText("ar", message), message).toMatch(ARABIC);
      if (message !== SCAN_FAILED) expect(errorText("ar", message), message).not.toBe(errorText("ar", SCAN_FAILED));
    }
  });

  it("never shows an unknown server sentence", () => {
    const secret = "052-1234567 leaked";
    expect(findingLabel("ar", { type: "phone", label: secret })).toBe("رقم الهاتف");
    expect(findingLabel("ar", { type: "new_type", label: secret })).toBe(appText("ar").unknownFinding);
    expect(findingAdvice("ar", secret)).toBe(appText("ar").unknownAdvice);
    expect(errorText("ar", secret)).toBe(errorText("ar", SCAN_FAILED));
    expect(findingAdvice("ar", "")).toBe("");
  });

  it("speaks to the user in the feminine everywhere", () => {
    const masculine = /(^|[\s.،؛])(حاول|تحقق|انقر|اسحب|راجع|افحص|اختر|تأكد|أوقف|امسح|واصل|غطّ|أخفه|فعّله)(?=[\s.،]|$)/;
    const all = [appTranslations, uiTranslations, advisorTranslations, historyTranslations].map((t) => t.ar);
    for (const [key, text] of strings([...all, messages.ar])) expect(text, key).not.toMatch(masculine);
  });
});

describe("number of findings", () => {
  it.each([[0, "لم يتم اكتشاف أي عناصر"], [1, "عنصر واحد للمراجعة"], [2, "عنصران للمراجعة"], [3, "3 عناصر للمراجعة"],
    [10, "10 عناصر للمراجعة"], [11, "11 عنصرًا للمراجعة"], [99, "99 عنصرًا للمراجعة"], [100, "100 عنصر للمراجعة"],
    [103, "103 عناصر للمراجعة"]])("uses the right Arabic form for %i", (count, words) => {
    expect(countText("ar", appText("ar").findingCount, count)).toBe(words);
  });

  it.each([["en", ["1 finding to review", "2 findings to review", "11 findings to review"]],
    ["he", ["ממצא אחד לבדיקה", "2 ממצאים לבדיקה", "11 ממצאים לבדיקה"]]])("stays the same in %s", (language, words) => {
    expect([1, 2, 11].map((count) => countText(language, appText(language).findingCount, count))).toEqual(words);
  });
});
