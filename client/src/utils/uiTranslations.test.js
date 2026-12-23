import { describe, expect, it } from "vitest";
import { uiTranslations } from "./uiTranslations.js";

const requiredKeys = [
  "settings",
  "closeSettings",
  "defaultBlurLevel",
  "hideAutomatically",
  "resetToDefaults",
  "save",
  "cancel",
  "settingsSaveError",
  "blurOptions",
  "blurLevel",
  "dontBlur",
  "hintWithAreas",
  "hintNoAreas",
  "undo",
  "clearAll",
  "downloadSafePhoto",
  "areaNotBlurred",
  "areaBlurred",
];

describe("UI translations", () => {
  it.each(Object.entries(uiTranslations))("includes drawer and popover strings for %s", (_language, translations) => {
    for (const key of requiredKeys) {
      expect(translations[key]).toEqual(expect.any(String));
    }

    expect(Object.keys(translations.groups)).toEqual(Object.keys(uiTranslations.en.groups));
    expect(Object.keys(translations.blurLevels)).toEqual(Object.keys(uiTranslations.en.blurLevels));
    expect(Object.keys(translations.video)).toEqual(Object.keys(uiTranslations.en.video));
    for (const value of Object.values(translations.video)) {
      expect(value).toEqual(expect.any(String));
    }
    expect(translations.areaNotBlurred).toContain("{type}");
    expect(translations.areaBlurred).toContain("{type}");
    expect(translations.areaBlurred).toContain("{level}");
  });
});
