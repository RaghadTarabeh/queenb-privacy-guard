
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  getAllowedFindingTypes,
} from "../src/services/riskService.js";

import {
  getRiskDefinitions,
} from "../src/services/advisorRiskDefinitions.js";

import {
  getAdvice,
} from "../src/services/advisorService.js";

import {
  landmarkTranslations,
  otherArabic,
  deviceTranslations,
  buildRepairCandidates,
} from "../scripts/advisor-repair-data.js";

import {
  assertValidation,
} from "../scripts/advisor-repair-validation.js";

const LANGUAGES = ["en", "he", "ar"];

const FIELDS = [
  "title",
  "explanation",
  "recommendation",
  "prevention",
];

function assertCompleteContent(content) {
  assert.deepEqual(
    Object.keys(content).sort(),
    [...FIELDS].sort()
  );

  for (const field of FIELDS) {
    assert.equal(typeof content[field], "string");
    assert.ok(content[field].trim().length > 0);
    assert.ok(content[field].length <= 2000);
  }
}

function existingOther() {
  return {
    type: "other",
    source: "ai",
    version: 1,
    translations: {
      en: {
        title: "Possible privacy detail",
        explanation: "A detail may reveal information.",
        recommendation: "Review the photo.",
        prevention: "Check the background.",
        status: "ai_verified",
      },
      he: {
        title: "פרט שעלול לפגוע בפרטיות",
        explanation: "פרט עשוי לחשוף מידע.",
        recommendation: "בדקו את התמונה.",
        prevention: "בדקו את הרקע.",
        status: "ai_verified",
      },
    },
  };
}

function candidates() {
  return buildRepairCandidates(existingOther());
}

function validResponse() {
  return {
    results: candidates().flatMap(item =>
      LANGUAGES.map(language => ({
        type: item.type,
        language,
        isValid: true,
        issues: [],
      }))
    ),
  };
}

// -----------------------------------------
// Risk definitions
// -----------------------------------------

test("covers all allowed risk types", () => {
  const types = [...getAllowedFindingTypes()];
  const definitions = getRiskDefinitions(types);

  assert.equal(types.length, 24);

  assert.deepEqual(
    Object.keys(definitions).sort(),
    types.sort()
  );

  for (const definition of Object.values(definitions)) {
    assert.ok(definition.trim().length > 0);
  }
});

test("returns only requested risk definitions", () => {
  const definitions = getRiskDefinitions([
    "device",
    "landmark",
    "device",
    "unknown",
    "__proto__",
  ]);

  assert.deepEqual(
    Object.keys(definitions),
    ["device", "landmark"]
  );
});

test("handles invalid risk definition input", () => {
  for (const input of [null, undefined, {}, "device"]) {
    assert.deepEqual(getRiskDefinitions(input), {});
  }
});

test("device definition refers to photo metadata", () => {
  const { device } = getRiskDefinitions(["device"]);

  assert.match(device, /metadata/i);
  assert.match(device, /low privacy risk/i);
  assert.match(device, /removing metadata/i);
});

test("landmark definition recommends optional protection", () => {
  const { landmark } = getRiskDefinitions(["landmark"]);

  assert.match(landmark, /optional/i);
  assert.match(landmark, /location private/i);
});

test("other definition does not assume specific details", () => {
  const { other } = getRiskDefinitions(["other"]);

  assert.match(other, /unknown/i);
  assert.match(other, /without assuming/i);
});

// -----------------------------------------
// Repair content
// -----------------------------------------

test("landmark has complete static advice in three languages", () => {
  assert.deepEqual(
    Object.keys(landmarkTranslations),
    LANGUAGES
  );

  for (const language of LANGUAGES) {
    assertCompleteContent(
      landmarkTranslations[language]
    );

    const advice = getAdvice("landmark", language);

    assert.equal(advice.type, "landmark");

    for (const field of FIELDS) {
      assert.equal(
        advice[field],
        landmarkTranslations[language][field]
      );
    }
  }
});

test("other Arabic contains all required content fields", () => {
  assertCompleteContent(otherArabic);

  for (const field of FIELDS) {
    assert.match(otherArabic[field], /[\u0600-\u06FF]/);
  }
});

test("device has complete metadata advice in three languages", () => {
  assert.deepEqual(
    Object.keys(deviceTranslations),
    LANGUAGES
  );

  for (const language of LANGUAGES) {
    assertCompleteContent(deviceTranslations[language]);
  }

  assert.match(
    deviceTranslations.en.recommendation,
    /metadata removed/i
  );

  assert.match(
    deviceTranslations.he.recommendation,
    /מטא־דאטה/
  );

  assert.match(
    deviceTranslations.ar.recommendation,
    /البيانات الوصفية|بياناتها الوصفية/
  );
});

test("repair targets exactly three risk types", () => {
  assert.deepEqual(
    candidates().map(item => item.type),
    ["landmark", "other", "device"]
  );
});

test("repair preserves existing other English and Hebrew", () => {
  const original = existingOther();
  const snapshot = structuredClone(original);

  const other = buildRepairCandidates(original)
    .find(item => item.type === "other");

  for (const language of ["en", "he"]) {
    for (const field of FIELDS) {
      assert.equal(
        other.translations[language][field],
        original.translations[language][field]
      );
    }

    assert.equal(
      Object.hasOwn(
        other.translations[language],
        "status"
      ),
      false
    );
  }

  assert.deepEqual(other.translations.ar, otherArabic);
  assert.deepEqual(original, snapshot);
});

test("repair rejects missing original translations", () => {
  assert.throws(
    () => buildRepairCandidates(null),
    /Existing other translations are required/
  );

  assert.throws(
    () => buildRepairCandidates({
      translations: { en: {} },
    }),
    /Existing other translations are required/
  );
});

// -----------------------------------------
// Repair validation safety
// -----------------------------------------

test("accepts nine successful unique validation results", () => {
  const response = validResponse();

  assert.equal(response.results.length, 9);

  assert.doesNotThrow(() =>
    assertValidation(response, candidates())
  );
});

test("rejects unavailable AI validation", () => {
  assert.throws(
    () => assertValidation(null, candidates()),
    /AI validation unavailable/
  );
});

test("rejects missing validation results", () => {
  const response = validResponse();
  response.results.pop();

  assert.throws(
    () => assertValidation(response, candidates()),
    /Not all translations passed validation/
  );
});

test("rejects duplicate validation results", () => {
  const response = validResponse();

  response.results.push({
    ...response.results[0],
  });

  assert.throws(
    () => assertValidation(response, candidates()),
    /Unexpected validation result/
  );
});

test("rejects unexpected risk types", () => {
  const response = validResponse();
  response.results[0].type = "phone";

  assert.throws(
    () => assertValidation(response, candidates()),
    /Unexpected validation result/
  );
});

test("rejects unexpected languages", () => {
  const response = validResponse();
  response.results[0].language = "fr";

  assert.throws(
    () => assertValidation(response, candidates()),
    /Unexpected validation result/
  );
});

test("rejects advice that failed AI validation", () => {
  const response = validResponse();

  response.results[0].isValid = false;
  response.results[0].issues = ["Incorrect advice"];

  assert.throws(
    () => assertValidation(response, candidates()),
    /Not all translations passed validation/
  );
});

test("rejects successful status with unresolved issues", () => {
  const response = validResponse();

  response.results[0].issues = ["Meaning changed"];

  assert.throws(
    () => assertValidation(response, candidates()),
    /Not all translations passed validation/
  );
});

test("rejects malformed validation issues", () => {
  const response = validResponse();
  response.results[0].issues = null;

  assert.throws(
    () => assertValidation(response, candidates()),
    /Not all translations passed validation/
  );
});

test("rejects non-boolean validation status", () => {
  const response = validResponse();
  response.results[0].isValid = "true";

  assert.throws(
    () => assertValidation(response, candidates()),
    /Not all translations passed validation/
  );
});
