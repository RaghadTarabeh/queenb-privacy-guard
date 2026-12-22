import { describe, expect, it } from "vitest";
import { FINDING_ICONS, RISK_ICONS } from "./findingInfo.js";
import { fill, formatDate, historyText, historyTranslations, insightText, typeLabel } from "./historyTranslations.js";

// { a: { b: "x {n}" } } -> [["a.b", "x {n}"]]
const flat = (value, path = "") => typeof value === "string"
  ? [[path, value]]
  : Object.entries(value).flatMap(([key, inner]) => flat(inner, path ? `${path}.${key}` : key));
const placeholders = (text) => (text.match(/\{\w+\}/g) || []).sort();
const english = flat(historyTranslations.en);

describe.each(["en", "he", "ar"])("history words in %s", (language) => {
  const text = historyTranslations[language];
  const words = flat(text);

  it("has every sentence, with the same placeholders", () => {
    expect(words.map(([key]) => key).sort()).toEqual(english.map(([key]) => key).sort());
    const byKey = Object.fromEntries(words);
    for (const [key, value] of english) {
      expect(byKey[key].trim(), key).not.toBe("");
      expect(placeholders(byKey[key]), key).toEqual(placeholders(value));
    }
  });

  it("is really translated", () => {
    if (language === "en") return;
    const script = language === "he" ? /[\u0590-\u05FF]/ : /[\u0600-\u06FF]/;
    for (const [key, value] of words) expect(value, key).toMatch(script);
  });

  it("names every finding type and risk level", () => {
    expect(Object.keys(text.types).sort()).toEqual(Object.keys(FINDING_ICONS).sort());
    for (const names of [text.risks, text.riskFilters]) {
      expect(Object.keys(names).sort()).toEqual(Object.keys(RISK_ICONS).sort());
    }
    expect(typeLabel(text, "something_new")).toBe(text.types.other);
    expect(typeLabel(text, "constructor")).toBe(text.types.other);
  });

  it("builds the recommendation from the key and the numbers, not from the English sentence", () => {
    const stats = { total: 12, insight: "ENGLISH FROM SERVER", thisWeek: { risky: 2 }, lastWeek: { risky: 5 } };
    const better = insightText(text, { ...stats, insightKey: "fewer_risky" });
    expect(better).toMatch(/2.*5/);
    expect(better).not.toMatch(/\{|ENGLISH/);
    expect(insightText(text, { ...stats, insightKey: "keep_going" })).toContain("12");
    expect(insightText(text, { ...stats, insightKey: "added_later" })).toContain("12");
    expect(insightText(text, { ...stats, insightKey: null })).toBe("");
  });

  it("formats dates and survives a broken one", () => {
    const date = formatDate("2026-12-22T12:05:00Z", language);
    expect(date).toMatch(/2026/);
    expect(date).toMatch(/22/);
    expect(formatDate("not a date", language)).toBe("");
  });
});

it("formats dates differently in each language", () => {
  expect(new Set(["en", "he", "ar"].map((l) => formatDate("2026-12-22T12:05:00Z", l))).size).toBe(3);
});

it("falls back to English and leaves unknown placeholders alone", () => {
  expect(historyText("fr")).toBe(historyTranslations.en);
  expect(fill("{a} {b}", { a: 0 })).toBe("0 {b}");
});
