import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LanguageProvider } from "../context/LanguageContext.jsx";
import HistoryPage, { HistoryStats, ScanCard } from "./HistoryPage.jsx";
import PageTabs from "./PageTabs.jsx";
import { historyTranslations } from "../utils/historyTranslations.js";

let language;
beforeEach(() => {
  vi.stubGlobal("localStorage", {
    getItem: (key) => (key === "language" ? language : null),
    setItem: () => {},
    removeItem: () => {},
  });
});
afterEach(() => vi.unstubAllGlobals());

const render = (node) => renderToStaticMarkup(<LanguageProvider>{node}</LanguageProvider>);

describe.each(["en", "he", "ar"])("history page in %s", (lang) => {
  const text = historyTranslations[lang];
  beforeEach(() => { language = lang; });

  it("translates the tabs", () => {
    const html = render(<PageTabs tab="history" onChange={() => {}} />);
    for (const words of [text.pages, text.scanTab, text.historyTab]) expect(html).toContain(words);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });

  it("starts with history off and translated words", () => {
    const html = render(<HistoryPage />);
    for (const words of [text.saveHistory, text.privacy, text.loading, text.scanList]) expect(html).toContain(words);
    expect(html).not.toContain("checked=\"\"");
    expect(html).not.toContain("role=\"alert\"");
  });

  it("translates statistics", () => {
    const stats = {
      total: 7, byRisk: { high: 3 }, byType: [{ type: "phone", count: 4 }], insightKey: "tip_phone",
      insight: "ENGLISH FROM SERVER", thisWeek: { risky: 1 }, lastWeek: { risky: 1 },
    };
    const html = render(<HistoryStats stats={stats} text={text} />);
    for (const words of [text.statistics, text.photosChecked, text.types.phone, text.insights.tip_phone]) {
      expect(html).toContain(words);
    }
    expect(html).not.toContain("ENGLISH");
  });

  it("translates a scan, its date and its delete button", () => {
    const scan = { _id: "1", riskLevel: "high", findingTypes: ["phone", "phone", "gps"], createdAt: "2026-12-22T12:05:00Z" };
    const html = render(<ScanCard scan={scan} text={text} language={lang} onDelete={() => {}} />);
    for (const words of [text.risks.high, text.types.gps]) expect(html).toContain(words);
    expect(html.split(text.types.phone)).toHaveLength(2); // shown once
    expect(html).toMatch(/aria-label="[^"{}]*2026[^"{}]*"/);

    const empty = render(<ScanCard scan={{ ...scan, findingTypes: [] }} text={text} language={lang} onDelete={() => {}} />);
    expect(empty).toContain(text.nothingPersonal);
  });
});
