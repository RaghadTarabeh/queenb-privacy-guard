/**
 * Privacy Advisor Controller tests.
 *
 * Tests request validation, cache reuse, AI generation,
 * translation repair, verification, fallback and retry handling.
 *
 * No external AI or MongoDB connection is used.
 */

import {
  test,
  mock,
  beforeEach,
} from "node:test";

import assert from "node:assert/strict";

import {
  getAdvice,
} from "../src/services/advisorService.js";

import {
  getAllowedFindingTypes,
} from "../src/services/riskService.js";

globalThis.fetch = () => {
  throw new Error("Network blocked");
};

// -----------------------------------------
// Mock dependencies
// -----------------------------------------

const getCachedAdvice = mock.fn(async () => []);
const getStoredAdvice = mock.fn(async () => []);
const generateAiAdvice = mock.fn(async () => null);
const repairAiTranslations = mock.fn(async () => null);
const validateAdviceBatch = mock.fn(async () => null);

const saveAdvice = mock.fn(
  async (type, translations, source) => ({
    type,
    translations,
    source,
  })
);

const tryStartAdvice = mock.fn(() => true);
const finishAdvice = mock.fn(() => {});

function stub(path, exports) {
  mock.module(
    new URL(
      "../src/" + path + ".js",
      import.meta.url
    ),
    { exports }
  );
}

stub("services/advisorCacheService", {
  getCachedAdvice,
  getStoredAdvice,
  saveAdvice,
});

stub("services/advisorAiService", {
  generateAiAdvice,
  repairAiTranslations,
});

stub("services/advisorValidationService", {
  validateAdviceBatch,
});

stub("services/advisorRetryService", {
  tryStartAdvice,
  finishAdvice,
});

const {
  explainFindings,
} = await import(
  "../src/controllers/advisorController.js"
);

// -----------------------------------------
// Test helpers
// -----------------------------------------

const english = {
  title: "Protect your privacy",
  explanation: "Personal information may be exposed.",
  recommendation: "Hide sensitive details.",
  prevention: "Review photos before sharing.",
};

const hebrew = {
  title: "Hebrew title",
  explanation: "Hebrew explanation",
  recommendation: "Hebrew recommendation",
  prevention: "Hebrew prevention",
};

const arabic = {
  title: "Arabic title",
  explanation: "Arabic explanation",
  recommendation: "Arabic recommendation",
  prevention: "Arabic prevention",
};

const contentByLanguage = {
  en: english,
  he: hebrew,
  ar: arabic,
};

function adviceItem(type = "phone") {
  return {
    type,
    translations: structuredClone(
      contentByLanguage
    ),
  };
}

function storedTranslation(
  language,
  status = "ai_verified",
  overrides = {}
) {
  return {
    ...contentByLanguage[language],
    status,
    verifiedAt: null,
    verificationNotes: "",
    ...overrides,
  };
}

function validationResult(
  type = "phone",
  language = "en",
  isValid = true,
  issues = []
) {
  return {
    type,
    language,
    isValid,
    issues,
  };
}

function approveAll(advice) {
  return {
    results: advice.flatMap((item) =>
      Object.keys(item.translations).map(
        (language) =>
          validationResult(item.type, language)
      )
    ),
  };
}

function enableAI(t) {
  const settings = {
    ADVISOR_AI_PROVIDER: "openai",
    OPENAI_API_KEY: "fake-test-key",
    ADVISOR_OPENAI_MODEL: "test-model",
  };

  const previous = {};

  for (const [key, value] of Object.entries(settings)) {
    previous[key] = process.env[key];
    process.env[key] = value;
  }

  t.after(() => {
    for (const key of Object.keys(settings)) {
      if (previous[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = previous[key];
      }
    }
  });
}

async function request(body) {
  let statusCode = 200;
  let response;

  const res = {
    status(code) {
      statusCode = code;
      return this;
    },

    json(value) {
      response = value;
      return this;
    },
  };

  await explainFindings(
    { body },
    res,
    (error) => {
      throw error;
    }
  );

  return {
    statusCode,
    body: response,
  };
}

function prepareSuccessfulGeneration() {
  generateAiAdvice.mock.mockImplementation(
    async (types) => ({
      advice: types.map(adviceItem),
    })
  );

  validateAdviceBatch.mock.mockImplementation(
    async (advice) => approveAll(advice)
  );
}

function savedTranslations() {
  assert.equal(
    saveAdvice.mock.callCount(),
    1
  );

  return saveAdvice.mock.calls[0].arguments[1];
}

beforeEach((t) => {
  const envKeys = [
    "ADVISOR_AI_PROVIDER",
    "OPENAI_API_KEY",
    "ADVISOR_OPENAI_MODEL",
    "OPENAI_MODEL",
  ];

  const previous = {};

  for (const key of envKeys) {
    previous[key] = process.env[key];
    delete process.env[key];
  }

  t.after(() => {
    for (const key of envKeys) {
      if (previous[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = previous[key];
      }
    }
  });

  const dependencies = [
    getCachedAdvice,
    getStoredAdvice,
    generateAiAdvice,
    repairAiTranslations,
    validateAdviceBatch,
    saveAdvice,
    tryStartAdvice,
    finishAdvice,
  ];

  for (const dependency of dependencies) {
    dependency.mock.resetCalls();
  }

  getCachedAdvice.mock.mockImplementation(
    async () => []
  );

  getStoredAdvice.mock.mockImplementation(
    async () => []
  );

  generateAiAdvice.mock.mockImplementation(
    async () => null
  );

  repairAiTranslations.mock.mockImplementation(
    async () => null
  );

  validateAdviceBatch.mock.mockImplementation(
    async () => null
  );

  saveAdvice.mock.mockImplementation(
    async (type, translations, source) => ({
      type,
      translations,
      source,
    })
  );

  tryStartAdvice.mock.mockImplementation(
    () => true
  );

  finishAdvice.mock.mockImplementation(
    () => {}
  );
});

// -----------------------------------------
// Request validation
// -----------------------------------------

test("rejects invalid finding types", async () => {
  for (const types of [
    null,
    undefined,
    "phone",
    {},
    [123],
    [""],
    ["x".repeat(51)],
    Array(51).fill("phone"),
  ]) {
    const result = await request({ types });

    assert.equal(result.statusCode, 400);

    assert.equal(
      result.body.error,
      "Invalid finding types"
    );
  }

  assert.equal(
    getCachedAdvice.mock.callCount(),
    0
  );
});

test("rejects unsupported languages", async () => {
  const result = await request({
    types: ["phone"],
    language: "fr",
  });

  assert.equal(result.statusCode, 400);

  assert.equal(
    result.body.error,
    "Unsupported language"
  );

  assert.equal(
    getCachedAdvice.mock.callCount(),
    0
  );
});

test("defaults to English", async () => {
  const result = await request({
    types: ["phone"],
  });

  assert.equal(result.body.language, "en");

  assert.deepEqual(
    result.body.advice,
    [getAdvice("phone", "en")]
  );
});

test("accepts an empty list without AI generation", async t => {
  enableAI(t);

  const result = await request({
    types: [],
    language: "he",
  });

  assert.deepEqual(result.body, {
    language: "he",
    source: "static",
    advice: [],
    unsupportedTypes: [],
  });

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );
});

test("filters unsupported types and removes duplicates", async () => {
  const result = await request({
    types: [
      "phone",
      "phone",
      "unknown_category",
      "__proto__",
    ],
  });

  assert.deepEqual(
    getCachedAdvice.mock.calls[0].arguments,
    [["phone"], "en"]
  );

  assert.equal(result.body.advice.length, 1);

  assert.deepEqual(
    result.body.unsupportedTypes,
    ["unknown_category", "__proto__"]
  );
});

// -----------------------------------------
// Static fallback and AI configuration
// -----------------------------------------

test("uses static advice when AI is disabled", async () => {
  const result = await request({
    types: ["phone", "address"],
    language: "he",
  });

  assert.equal(result.body.source, "static");

  assert.deepEqual(result.body.advice, [
    getAdvice("phone", "he"),
    getAdvice("address", "he"),
  ]);

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );
});

test("does not generate advice without API key", async t => {
  enableAI(t);

  delete process.env.OPENAI_API_KEY;

  const result = await request({
    types: ["phone"],
  });

  assert.equal(result.body.source, "static");

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );
});

test("does not generate advice without configured model", async t => {
  enableAI(t);

  delete process.env.ADVISOR_OPENAI_MODEL;
  delete process.env.OPENAI_MODEL;

  const result = await request({
    types: ["phone"],
  });

  assert.equal(result.body.source, "static");

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );
});

// -----------------------------------------
// Cache reuse
// -----------------------------------------

test("returns cached advice without AI requests", async t => {
  enableAI(t);

  const cached = {
    type: "phone",
    ...hebrew,
  };

  getCachedAdvice.mock.mockImplementation(
    async () => [cached]
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "cache");

  assert.deepEqual(
    result.body.advice,
    [cached]
  );

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );

  assert.equal(
    validateAdviceBatch.mock.callCount(),
    0
  );

  assert.equal(
    tryStartAdvice.mock.callCount(),
    0
  );
});

test("uses cached and static advice together", async () => {
  getCachedAdvice.mock.mockImplementation(
    async () => [{
      type: "phone",
      ...english,
    }]
  );

  const result = await request({
    types: ["address", "phone"],
  });

  assert.equal(result.body.source, "mixed");

  assert.deepEqual(
    result.body.advice.map((item) => item.type),
    ["address", "phone"]
  );
});

test("uses advice saved by another request", async t => {
  enableAI(t);

  getStoredAdvice.mock.mockImplementation(
    async () => [{
      type: "phone",
      translations: {
        en: storedTranslation("en"),
        he: storedTranslation("he"),
      },
    }]
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "cache");

  assert.deepEqual(result.body.advice, [
    {
      type: "phone",
      ...hebrew,
    },
  ]);

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );

  assert.deepEqual(
    finishAdvice.mock.calls[0].arguments,
    ["phone", true]
  );
});

// -----------------------------------------
// AI generation
// -----------------------------------------

test("generates validates and saves new advice", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "ai");

  assert.deepEqual(result.body.advice, [
    {
      type: "phone",
      ...hebrew,
    },
  ]);

  assert.deepEqual(
    generateAiAdvice.mock.calls[0].arguments,
    [["phone"]]
  );

  assert.equal(
    validateAdviceBatch.mock.callCount(),
    1
  );

  const saved = savedTranslations();

  for (const language of ["en", "he", "ar"]) {
    assert.equal(
      saved[language].status,
      "ai_verified"
    );

    assert.ok(
      saved[language].verifiedAt instanceof Date
    );
  }

  assert.deepEqual(
    finishAdvice.mock.calls[0].arguments,
    ["phone", true]
  );
});

test("generates only missing recommendations", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  getCachedAdvice.mock.mockImplementation(
    async () => [{
      type: "phone",
      ...english,
    }]
  );

  const result = await request({
    types: ["phone", "address"],
  });

  assert.deepEqual(
    generateAiAdvice.mock.calls[0].arguments,
    [["address"]]
  );

  assert.equal(result.body.source, "mixed");
  assert.equal(result.body.advice.length, 2);
});

test("limits generation to five categories", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  const types = [
    ...getAllowedFindingTypes(),
  ].slice(0, 6);

  assert.equal(types.length, 6);

  await request({ types });

  assert.equal(
    generateAiAdvice.mock.calls[0]
      .arguments[0].length,
    5
  );

  assert.equal(
    saveAdvice.mock.callCount(),
    5
  );

  assert.equal(
    finishAdvice.mock.callCount(),
    5
  );
});

test("ignores extra private request fields", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  await request({
    types: ["phone"],
    language: "en",
    image: "synthetic image data",
    phone: "synthetic private value",
    metadata: {
      private: true,
    },
  });

  assert.deepEqual(
    generateAiAdvice.mock.calls[0].arguments,
    [["phone"]]
  );

  const validationInput =
    validateAdviceBatch.mock.calls[0].arguments;

  assert.ok(
    !JSON.stringify(validationInput)
      .includes("synthetic")
  );
});

test("ignores unrequested generated categories", async t => {
  enableAI(t);

  generateAiAdvice.mock.mockImplementation(
    async () => ({
      advice: [
        adviceItem("phone"),
        adviceItem("address"),
      ],
    })
  );

  validateAdviceBatch.mock.mockImplementation(
    async (advice) => approveAll(advice)
  );

  await request({
    types: ["phone"],
  });

  assert.equal(saveAdvice.mock.callCount(), 1);

  assert.equal(
    saveAdvice.mock.calls[0].arguments[0],
    "phone"
  );
});

test("rejects duplicate generated categories", async t => {
  enableAI(t);

  generateAiAdvice.mock.mockImplementation(
    async () => ({
      advice: [
        adviceItem("phone"),
        adviceItem("phone"),
      ],
    })
  );

  const result = await request({
    types: ["phone"],
  });

  assert.equal(result.body.source, "static");

  assert.equal(
    validateAdviceBatch.mock.callCount(),
    0
  );

  assert.equal(saveAdvice.mock.callCount(), 0);
});

test("rejects incomplete generated advice", async t => {
  enableAI(t);

  const incomplete = adviceItem();

  delete incomplete.translations.ar;

  generateAiAdvice.mock.mockImplementation(
    async () => ({
      advice: [incomplete],
    })
  );

  const result = await request({
    types: ["phone"],
  });

  assert.equal(result.body.source, "static");
  assert.equal(saveAdvice.mock.callCount(), 0);
});

test("rejects oversized generated content", async t => {
  enableAI(t);

  const invalid = adviceItem();

  invalid.translations.he.title =
    "x".repeat(2001);

  generateAiAdvice.mock.mockImplementation(
    async () => ({
      advice: [invalid],
    })
  );

  await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(saveAdvice.mock.callCount(), 0);
});

test("normalizes content and ignores supplied AI status", async t => {
  enableAI(t);

  const generated = adviceItem();

  generated.translations.he.title =
    "  Hebrew title  ";

  generated.translations.he.status =
    "approved";

  generated.translations.he.extra =
    "Unexpected field";

  generateAiAdvice.mock.mockImplementation(
    async () => ({
      advice: [generated],
    })
  );

  validateAdviceBatch.mock.mockImplementation(
    async (advice) => approveAll(advice)
  );

  await request({
    types: ["phone"],
    language: "he",
  });

  const saved = savedTranslations();

  assert.equal(
    saved.he.title,
    "Hebrew title"
  );

  assert.equal(
    saved.he.status,
    "ai_verified"
  );

  assert.equal(saved.he.extra, undefined);
});

// -----------------------------------------
// Verification safety
// -----------------------------------------

test("does not display advice without verification", async t => {
  enableAI(t);

  generateAiAdvice.mock.mockImplementation(
    async () => ({
      advice: [adviceItem()],
    })
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "static");

  const saved = savedTranslations();

  for (const language of ["en", "he", "ar"]) {
    assert.equal(
      saved[language].status,
      "pending"
    );

    assert.equal(
      saved[language].verifiedAt,
      null
    );
  }

  assert.deepEqual(
    finishAdvice.mock.calls[0].arguments,
    ["phone", false]
  );
});

test("rejects all translations when English fails validation", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  validateAdviceBatch.mock.mockImplementation(
    async () => ({
      results: [
        validationResult(
          "phone",
          "en",
          false,
          ["Unsafe advice"]
        ),
        validationResult("phone", "he"),
        validationResult("phone", "ar"),
      ],
    })
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "static");

  const saved = savedTranslations();

  for (const language of ["en", "he", "ar"]) {
    assert.equal(
      saved[language].status,
      "rejected"
    );
  }
});

test("does not approve translations without English validation", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  validateAdviceBatch.mock.mockImplementation(
    async () => ({
      results: [
        validationResult("phone", "he"),
        validationResult("phone", "ar"),
      ],
    })
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "static");

  assert.equal(
    savedTranslations().he.status,
    "pending"
  );
});

test("discards duplicate validation results", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  validateAdviceBatch.mock.mockImplementation(
    async () => ({
      results: [
        validationResult("phone", "en"),
        validationResult("phone", "he"),
        validationResult("phone", "he"),
        validationResult("phone", "ar"),
      ],
    })
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "static");

  assert.equal(
    savedTranslations().he.status,
    "pending"
  );
});

test("rejects malformed validation results", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  validateAdviceBatch.mock.mockImplementation(
    async () => ({
      results: [
        validationResult("phone", "en"),
        {
          type: "phone",
          language: "he",
          isValid: "true",
          issues: [],
        },
      ],
    })
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "static");

  assert.equal(
    savedTranslations().he.status,
    "pending"
  );
});

test("does not approve results containing unresolved issues", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  validateAdviceBatch.mock.mockImplementation(
    async () => ({
      results: [
        validationResult("phone", "en"),
        validationResult(
          "phone",
          "he",
          true,
          ["Unresolved problem"]
        ),
      ],
    })
  );

  await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(
    savedTranslations().he.status,
    "pending"
  );
});

test("allows verified language while another remains rejected", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  validateAdviceBatch.mock.mockImplementation(
    async () => ({
      results: [
        validationResult("phone", "en"),
        validationResult("phone", "he"),
        validationResult(
          "phone",
          "ar",
          false,
          ["Incomplete translation"]
        ),
      ],
    })
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "ai");

  assert.equal(
    savedTranslations().ar.status,
    "rejected"
  );

  assert.deepEqual(
    finishAdvice.mock.calls[0].arguments,
    ["phone", false]
  );
});

// -----------------------------------------
// Existing advice and translation repairs
// -----------------------------------------

test("repairs missing translations using stored English", async t => {
  enableAI(t);

  getStoredAdvice.mock.mockImplementation(
    async () => [{
      type: "phone",
      translations: {
        en: storedTranslation("en"),
      },
    }]
  );

  repairAiTranslations.mock.mockImplementation(
    async () => ({
      repairs: [
        {
          type: "phone",
          language: "he",
          translation: hebrew,
        },
        {
          type: "phone",
          language: "ar",
          translation: arabic,
        },
      ],
    })
  );

  validateAdviceBatch.mock.mockImplementation(
    async (advice) => approveAll(advice)
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "ai");

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );

  assert.deepEqual(
    repairAiTranslations.mock.calls[0].arguments,
    [[{
      type: "phone",
      english,
      languages: ["he", "ar"],
    }]]
  );

  assert.equal(
    savedTranslations().en.title,
    english.title
  );
});

test("repairs rejected translations only", async t => {
  enableAI(t);

  getStoredAdvice.mock.mockImplementation(
    async () => [{
      type: "phone",
      translations: {
        en: storedTranslation("en"),
        he: storedTranslation("he", "rejected"),
        ar: storedTranslation("ar"),
      },
    }]
  );

  repairAiTranslations.mock.mockImplementation(
    async () => ({
      repairs: [{
        type: "phone",
        language: "he",
        translation: hebrew,
      }],
    })
  );

  validateAdviceBatch.mock.mockImplementation(
    async (advice) => approveAll(advice)
  );

  await request({
    types: ["phone"],
    language: "he",
  });

  assert.deepEqual(
    repairAiTranslations.mock.calls[0]
      .arguments[0][0].languages,
    ["he"]
  );

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );
});

test("revalidates pending advice without regenerating it", async t => {
  enableAI(t);

  getStoredAdvice.mock.mockImplementation(
    async () => [{
      type: "phone",
      translations: {
        en: storedTranslation("en", "pending"),
        he: storedTranslation("he", "pending"),
        ar: storedTranslation("ar", "pending"),
      },
    }]
  );

  validateAdviceBatch.mock.mockImplementation(
    async (advice) => approveAll(advice)
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "ai");

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );

  assert.equal(
    repairAiTranslations.mock.callCount(),
    0
  );

  assert.equal(
    validateAdviceBatch.mock.callCount(),
    1
  );
});

test("regenerates rejected English without verified content", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  getStoredAdvice.mock.mockImplementation(
    async () => [{
      type: "phone",
      translations: {
        en: storedTranslation("en", "rejected"),
        he: storedTranslation("he", "rejected"),
      },
    }]
  );

  const result = await request({
    types: ["phone"],
  });

  assert.equal(result.body.source, "ai");

  assert.deepEqual(
    generateAiAdvice.mock.calls[0].arguments,
    [["phone"]]
  );
});

test("does not regenerate malformed verified records", async t => {
  enableAI(t);

  getStoredAdvice.mock.mockImplementation(
    async () => [{
      type: "phone",
      translations: {
        en: storedTranslation(
          "en",
          "approved",
          { title: "" }
        ),
      },
    }]
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "static");

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );

  assert.equal(
    repairAiTranslations.mock.callCount(),
    0
  );

  assert.equal(saveAdvice.mock.callCount(), 0);
});

test("discards duplicate repaired translations", async t => {
  enableAI(t);

  getStoredAdvice.mock.mockImplementation(
    async () => [{
      type: "phone",
      translations: {
        en: storedTranslation("en"),
        ar: storedTranslation("ar"),
      },
    }]
  );

  const repair = {
    type: "phone",
    language: "he",
    translation: hebrew,
  };

  repairAiTranslations.mock.mockImplementation(
    async () => ({
      repairs: [repair, repair],
    })
  );

  validateAdviceBatch.mock.mockImplementation(
    async (advice) => approveAll(advice)
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "static");

  assert.equal(
    savedTranslations().he,
    undefined
  );
});

// -----------------------------------------
// Failure handling and retry protection
// -----------------------------------------

test("does not spend AI resources when database is unavailable", async t => {
  enableAI(t);

  getStoredAdvice.mock.mockImplementation(
    async () => null
  );

  const result = await request({
    types: ["phone"],
  });

  assert.equal(result.body.source, "static");

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );

  assert.deepEqual(
    finishAdvice.mock.calls[0].arguments,
    ["phone", false]
  );
});

test("skips categories blocked by retry protection", async t => {
  enableAI(t);

  tryStartAdvice.mock.mockImplementation(
    () => false
  );

  const result = await request({
    types: ["phone"],
  });

  assert.equal(result.body.source, "static");

  assert.equal(
    getStoredAdvice.mock.callCount(),
    0
  );

  assert.equal(
    generateAiAdvice.mock.callCount(),
    0
  );

  assert.equal(
    finishAdvice.mock.callCount(),
    0
  );
});

test("falls back when AI generation fails", async t => {
  enableAI(t);

  const result = await request({
    types: ["phone"],
  });

  assert.equal(result.body.source, "static");

  assert.equal(saveAdvice.mock.callCount(), 0);

  assert.deepEqual(
    finishAdvice.mock.calls[0].arguments,
    ["phone", false]
  );
});

test("releases reserved categories after unexpected errors", async t => {
  enableAI(t);

  generateAiAdvice.mock.mockImplementation(
    async () => {
      throw new Error("Simulated AI failure");
    }
  );

  const result = await request({
    types: ["phone", "address"],
  });

  assert.equal(result.body.source, "static");

  assert.deepEqual(
    finishAdvice.mock.calls.map(
      (call) => call.arguments
    ),
    [
      ["phone", false],
      ["address", false],
    ]
  );
});

test("does not display generated advice when saving fails", async t => {
  enableAI(t);
  prepareSuccessfulGeneration();

  saveAdvice.mock.mockImplementation(
    async () => null
  );

  const result = await request({
    types: ["phone"],
    language: "he",
  });

  assert.equal(result.body.source, "static");

  assert.deepEqual(result.body.advice, [
    getAdvice("phone", "he"),
  ]);

  assert.deepEqual(
    finishAdvice.mock.calls[0].arguments,
    ["phone", false]
  );
});

test("reports categories without available advice", async () => {
  const result = await request({
    types: ["email", "unknown_category"],
  });

  assert.deepEqual(result.body.advice, []);

  assert.deepEqual(
    result.body.unsupportedTypes,
    ["email", "unknown_category"]
  );
});