import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildReport, getAllowedFindingTypes } from "../../../server/src/services/riskService.js";
import { appText, appTranslations, errorText, findingAdvice, findingLabel, SCAN_FAILED } from "./appTranslations.js";
import { advisorTranslations } from "./advisorTranslations.js";
import { uiTranslations } from "./uiTranslations.js";

const HEBREW = /[\u0590-\u05FF]/;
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

it.each(["en", "ar"])("keeps the server's sentences as they were in %s", (language) => {
  for (const { label, tip, type } of findings) {
    expect(findingLabel(language, { type, label })).toBe(label);
    expect(findingAdvice(language, tip)).toBe(tip);
  }
  expect(errorText(language, SCAN_FAILED)).toBe(SCAN_FAILED);
  expect(appText(language)).toBe(appTranslations.en);
});
