import { describe, expect, it } from "vitest";
import { isProtected, protectedFormat, readPhotoRequest, WHATSAPP_ORIGIN } from "./photoRequest.js";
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
