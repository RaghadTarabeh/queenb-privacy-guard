import { describe, expect, it } from "vitest";
import {
  coverSuggestions, isCleanReport, isPendingSuggestion, isProtected, keepUserAreas, protectedFormat, readAutoCheck, readPhotoRequest, saveAutoCheck, WHATSAPP_ORIGIN,
} from "./photoRequest.js";
import { createDetectedAreas } from "../../App.jsx";
import { whatsappTranslations } from "./translations.js";

const photo = new Blob(["x"], { type: "image/jpeg" });
const message = (changes = {}) => ({
  origin: WHATSAPP_ORIGIN, data: { type: "privacy-guard-photo", file: photo }, ports: [{}], ...changes,
});

describe("readPhotoRequest", () => {
  it("accepts one photo from WhatsApp Web", () => {
    expect(readPhotoRequest(message())?.file).toBe(photo);
  });

  it("ignores other sites, other messages, other files and a missing port", () => {
    expect(readPhotoRequest(message({ origin: "https://example.com" }))).toBeNull();
    expect(readPhotoRequest(message({ data: { type: "other", file: photo } }))).toBeNull();
    expect(readPhotoRequest(message({ data: { type: "privacy-guard-photo", file: "x" } }))).toBeNull();
    expect(readPhotoRequest(message({
      data: { type: "privacy-guard-photo", file: new Blob(["x"], { type: "application/pdf" }) },
    }))).toBeNull();
    expect(readPhotoRequest(message({ ports: [] }))).toBeNull();
  });
});

describe("isProtected", () => {
  it("needs a covered area or removed file data", () => {
    expect(isProtected([], [])).toBe(false);
    expect(isProtected([{ blurred: false }], [{ source: "image" }])).toBe(false);
    expect(isProtected([{ blurred: true }])).toBe(true);
    expect(isProtected([], [{ source: "metadata" }])).toBe(true);
  });
});

describe("isCleanReport", () => {
  const clean = { riskLevel: "safe", findings: [], metadata: {} };

  it("accepts only a finished check without findings", () => {
    expect(isCleanReport(clean)).toBe(true);
    expect(isCleanReport({ ...clean, metadata: { peopleDetection: { face: "ok", person: "ok" } } })).toBe(true);
    expect(isCleanReport({ ...clean, metadata: { peopleDetection: { face: "failed", person: "ok" } } })).toBe(false);
    expect(isCleanReport({ ...clean, riskLevel: "low", findings: [{ type: "other" }] })).toBe(false);
    expect(isCleanReport(null)).toBe(false);
  });
});

describe("suggested screens", () => {
  const box = { x: 0, y: 0.5, width: 1, height: 0.5 };
  const findings = [
    { type: "credit_card", label: "Credit card number", box: { x: 0.7, y: 0.8, width: 0.1, height: 0.1 } },
    { type: "screen", label: "Possible screen", box, suggested: true },
  ];
  const areas = createDetectedAreas(findings, "solid", []);

  it("lie under the findings and cover nothing until the user accepts", () => {
    expect(areas.map((area) => [area.findingType, area.blurred])).toEqual([["screen", false], ["credit_card", true]]);
    expect(isProtected(areas.slice(0, 1))).toBe(false);
    const covered = coverSuggestions(areas);
    expect(covered.every((area) => area.blurred)).toBe(true);
    expect(covered.some(isPendingSuggestion)).toBe(false);
    expect(areas[0].blurred).toBe(false); // the earlier step stays, so undo works
  });

  it("a second check keeps covered areas and adds only new ones", () => {
    const manual = { id: "manual-0", source: "manual", box: { x: 0, y: 0, width: 0.1, height: 0.1 }, blurred: true };
    const next = keepUserAreas([...coverSuggestions(areas), manual],
      createDetectedAreas([...findings, { type: "passport", label: "Passport", box }], "solid", []));
    expect(next.map((area) => area.findingType ?? area.source)).toEqual(["passport", "screen", "credit_card", "manual"]);
    expect(next.every((area) => area.blurred)).toBe(true);
    expect(new Set(next.map((area) => area.id)).size).toBe(4);
  });
});

it("checks automatically only after the user turned it on", () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  expect(readAutoCheck(storage)).toBe(false);
  saveAutoCheck(true, storage);
  expect(readAutoCheck(storage)).toBe(true);
  saveAutoCheck(false, storage);
  expect(readAutoCheck(storage)).toBe(false);
  expect(readAutoCheck({ getItem() { throw new Error("blocked"); } })).toBe(false);
});

it("keeps PNG for formats that can be transparent and never reuses the original name", () => {
  expect(protectedFormat("image/png").type).toBe("image/png");
  expect(protectedFormat("image/webp").type).toBe("image/png");
  expect(protectedFormat("image/jpeg")).toEqual({ type: "image/jpeg", name: "protected-photo.jpg" });
});

it("has every text in all three languages", () => {
  const keys = Object.keys(whatsappTranslations.en).sort();
  for (const language of ["he", "ar"]) {
    expect(Object.keys(whatsappTranslations[language]).sort()).toEqual(keys);
    expect(Object.values(whatsappTranslations[language]).every(Boolean)).toBe(true);
  }
});
