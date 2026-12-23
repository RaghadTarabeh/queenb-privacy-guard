import { describe, expect, it } from "vitest";
import {
  coverSuggestions, isCleanReport, isPendingSuggestion, isProtected, keepUserAreas, protectedFormat, readAutoCheck, readPhotoRequest, saveAutoCheck, waitForPhoto, WHATSAPP_ORIGIN,
} from "./photoRequest.js";
import { createDetectedAreas } from "../../App.jsx";
import { whatsappTranslations } from "./translations.js";

const photo = new Blob(["x"], { type: "image/jpeg" });
// The page around the panel, and some other window.
const parent = { name: "parent" };
const stranger = { name: "stranger" };
const message = (changes = {}) => ({
  origin: WHATSAPP_ORIGIN, source: parent, data: { type: "privacy-guard-photo", file: photo }, ports: [{}], ...changes,
});

describe("readPhotoRequest", () => {
  it("accepts one photo from WhatsApp Web", () => {
    expect(readPhotoRequest(message(), parent)?.file).toBe(photo);
  });

  it("ignores other sites, other messages, other files and a missing port", () => {
    for (const origin of ["https://example.com", "http://web.whatsapp.com", "https://web.whatsapp.com.example.com", "null", ""]) {
      expect(readPhotoRequest(message({ origin }), parent)).toBeNull();
    }
    expect(readPhotoRequest(message({ data: { type: "other", file: photo } }), parent)).toBeNull();
    expect(readPhotoRequest(message({ data: null }), parent)).toBeNull();
    expect(readPhotoRequest(message({ data: { type: "privacy-guard-photo", file: "x" } }), parent)).toBeNull();
    expect(readPhotoRequest(message({
      data: { type: "privacy-guard-photo", file: new Blob(["x"], { type: "application/pdf" }) },
    }), parent)).toBeNull();
    expect(readPhotoRequest(message({ ports: [] }), parent)).toBeNull();
    expect(readPhotoRequest(message({ ports: undefined }), parent)).toBeNull();
  });

  it("ignores the right origin when another window, or no window, sent the message", () => {
    expect(readPhotoRequest(message({ source: stranger }), parent)).toBeNull();
    expect(readPhotoRequest(message({ source: null }), parent)).toBeNull();
    const { source, ...withoutSource } = message();
    expect(readPhotoRequest(withoutSource, parent)).toBeNull();
  });

  it("ignores everything when the page around the panel is unknown", () => {
    expect(readPhotoRequest(message())).toBeNull();
    expect(readPhotoRequest(message({ source: null }), null)).toBeNull();
    expect(readPhotoRequest(message({ source: undefined }), undefined)).toBeNull();
  });

  it("keeps listening after refused messages, and takes only one photo", () => {
    const listeners = new Set();
    const view = {
      parent,
      addEventListener: (type, listener) => listeners.add(listener),
      removeEventListener: (type, listener) => listeners.delete(listener),
    };
    const send = (event) => [...listeners].forEach((listener) => listener(event));
    const received = [];
    waitForPhoto((request) => received.push(request.file), view);
    send(message({ source: stranger }));
    send(message({ origin: "https://example.com" }));
    send(message({ ports: [] }));
    expect(received).toEqual([]);
    send(message());
    send(message());
    expect(received).toEqual([photo]);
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
