import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LanguageProvider } from "../context/LanguageContext.jsx";
import { areaName } from "./ImagePreview.jsx";
import ImageUploader from "./ImageUploader.jsx";
import RiskReport, { ScanStatus } from "./RiskReport.jsx";

let language;
beforeEach(() => {
  vi.stubGlobal("localStorage", { getItem: (key) => (key === "language" ? language : null), setItem: () => {} });
});
afterEach(() => vi.unstubAllGlobals());

function show(node, lang) {
  language = lang;
  return renderToStaticMarkup(<LanguageProvider>{node}</LanguageProvider>);
}

const notice = "Some checks for faces or people were unavailable. Review the photo before sharing.";
const ok = { face: "ok", person: "ok" };
const phone = { type: "phone", source: "image", severity: "high", label: "Phone number", tip: "A phone number may allow direct contact. Hide it if it should stay private." };
const report = (findings, riskLevel, extra = {}) => ({ findings, riskLevel, metadata: { peopleDetection: ok }, ...extra });
const render = (value, lang) => show(<RiskReport report={value} />, lang);

describe("scan report", () => {
  it.each([["high", "סיכון גבוה"], ["medium", "סיכון בינוני"], ["low", "סיכון נמוך"]])("names the %s risk", (level, words) => {
    const html = render(report([{ ...phone, severity: level }], level), "he");
    for (const text of ["תוצאות סריקת הפרטיות", words, "ממצא אחד לבדיקה", "מספר טלפון"]) expect(html).toContain(text);
    expect(html).toContain('<bdi dir="ltr">•••-•••-••••</bdi>');
  });

  it("uses the plural and groups faces", () => {
    const face = { type: "face", source: "image", severity: "medium", label: "Visible face", tip: "" };
    const html = render(report([face, face, phone], "high"), "he");
    expect(html).toContain("3 ממצאים לבדיקה");
    expect(html).toMatch(/<\/bdi> <bdi[^>]*>× 2<\/bdi>/);
  });

  it("says a clean photo is clean only after a full scan", () => {
    expect(render(report([], "safe"), "he")).toContain("לא זוהה מידע רגיש.");
    const vision = render(report([], "safe", { visionRequested: true, metadata: { peopleDetection: ok, coverage: { vision: "failed" } } }), "he");
    expect(vision).toContain("סריקה חלקית");
    expect(vision).toContain("הבדיקה המקוונת עם AI לא הושלמה. הבדיקות המקומיות בוצעו. בדקי היטב את התמונה לפני השיתוף.");
    expect(vision).not.toContain("לא זוהה מידע רגיש.");
  });

  it("still recognises the server's incomplete warning, alone or added to another tip", () => {
    const alone = { type: "other", source: "image", severity: "low", label: "Incomplete scan", tip: notice };
    for (const findings of [[alone], [{ ...phone, tip: `${phone.tip} ${notice}` }]]) {
      const html = render({ findings, riskLevel: findings[0].severity, metadata: {} }, "he");
      expect(html).toContain("סריקה חלקית");
      expect(html).not.toMatch(/Some checks|Incomplete/);
      expect(html).not.toContain("לא זוהה מידע רגיש.");
    }
  });

  it.each(["en", "ar"])("keeps the original words in %s", (lang) => {
    const html = render(report([phone], "high"), lang);
    for (const text of ["Privacy scan results", "High risk", "1 finding to review", "Phone number", phone.tip]) expect(html).toContain(text);
    expect(render(report([], "safe", { visionRequested: true, metadata: { peopleDetection: ok, coverage: { vision: "skipped" } } }), lang))
      .toContain("The online AI check wasn’t available. Local checks ran. Review your photo carefully before sharing.");
  });
});

it("translates errors and hides unknown ones", () => {
  expect(show(<ScanStatus error="The photo check took too long. Try again." />, "he")).toContain("בדיקת התמונה נמשכה יותר מדי זמן. נסי שוב.");
  expect(show(<ScanStatus error="ECONNREFUSED 10.0.0.1" />, "he")).not.toContain("ECONNREFUSED");
});

it("keeps the full meaning of the online check in Hebrew, unticked", () => {
  const html = show(<ImageUploader onSelect={() => {}} visionAvailable />, "he");
  for (const text of ["בחרי תמונה לבדיקה", "רק התמונה הבאה", "OpenAI", "תשמור עותק"]) expect(html).toContain(text);
  expect(html).not.toContain("checked");
});

it("names an area in the chosen language, also when it was drawn by hand", () => {
  const manual = { source: "manual", type: "Manual area" };
  const auto = { source: "auto", type: "Visible face", findingType: "face" };
  expect([areaName(manual, "he"), areaName(auto, "he")]).toEqual(["אזור שסומן ידנית", "פנים"]);
  expect([areaName(manual, "en"), areaName(auto, "en")]).toEqual(["Manual area", "Visible face"]);
});
