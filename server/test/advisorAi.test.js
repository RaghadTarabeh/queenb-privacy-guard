/**
 * Privacy Advisor AI Service tests.
 *
 * Tests advice generation, input filtering,
 * translation repair and response validation.
 *
 * No external AI requests are made.
 */

import { test, mock, beforeEach } from "node:test";
import assert from "node:assert/strict";

delete process.env.OPENAI_API_KEY;

globalThis.fetch = () => {
  throw new Error("Network blocked");
};

const requestAdvisorJson = mock.fn(
  async () => null
);

// Replace the external AI transport.
mock.module(
  new URL(
    "../src/services/advisorOpenAiService.js",
    import.meta.url
  ),
  {
    exports: {
      requestAdvisorJson,
    },
  }
);

const {
  generateAiAdvice,
  repairAiTranslations,
} = await import(
  "../src/services/advisorAiService.js"
);

const {
  getAllowedFindingTypes,
} = await import(
  "../src/services/riskService.js"
);

const allowedTypes = getAllowedFindingTypes();

const english = {
  title: "Protect your privacy",
  explanation: "Personal information may be exposed.",
  recommendation: "Hide sensitive details.",
  prevention: "Review photos before sharing.",
};

const translation = {
  title: "Translated title",
  explanation: "Translated explanation",
  recommendation: "Translated recommendation",
  prevention: "Translated prevention",
};

function repairItem(
  type = "phone",
  languages = ["he", "ar"],
  content = english
) {
  return {
    type,
    english: content,
    languages,
  };
}

function repairResult(
  type = "phone",
  language = "he",
  content = translation
) {
  return {
    type,
    language,
    translation: content,
  };
}

function getRequest() {
  assert.equal(
    requestAdvisorJson.mock.callCount(),
    1
  );

  return requestAdvisorJson.mock.calls[0].arguments;
}

function getRepairInput(prompt) {
  const match = prompt.match(
    /Input:\s*([^\r\n]+)/
  );

  assert.ok(match);

  return JSON.parse(match[1]);
}

beforeEach(() => {
  requestAdvisorJson.mock.resetCalls();

  requestAdvisorJson.mock.mockImplementation(
    async () => null
  );
});

// -----------------------------------------
// Advice generation
// -----------------------------------------

test("rejects invalid generation input", async () => {
  for (const input of [
    null,
    undefined,
    "phone",
    {},
    123,
  ]) {
    assert.equal(
      await generateAiAdvice(input),
      null
    );
  }

  assert.equal(
    requestAdvisorJson.mock.callCount(),
    0
  );
});

test("does not generate advice for an empty list", async () => {
  assert.equal(
    await generateAiAdvice([]),
    null
  );

  assert.equal(
    requestAdvisorJson.mock.callCount(),
    0
  );
});

test("rejects unsupported risk categories", async () => {
  assert.equal(
    await generateAiAdvice([
      "unknown_type",
      "invalid_type",
      null,
    ]),
    null
  );

  assert.equal(
    requestAdvisorJson.mock.callCount(),
    0
  );
});

test("filters unsupported types and removes duplicates", async () => {
  await generateAiAdvice([
    "phone",
    "unknown_type",
    "phone",
    "address",
  ]);

  const [prompt, name, schema] = getRequest();

  assert.equal(name, "privacy_advice");

  assert.deepEqual(
    schema.properties.advice.items
      .properties.type.enum,
    ["phone", "address"]
  );

  assert.ok(
    prompt.includes('["phone","address"]')
  );

  assert.ok(
    !prompt.includes("unknown_type")
  );
});

test("limits generation to five categories", async () => {
  assert.ok(allowedTypes.length >= 6);

  await generateAiAdvice(
    allowedTypes.slice(0, 6)
  );

  const [, , schema] = getRequest();

  assert.deepEqual(
    schema.properties.advice.items
      .properties.type.enum,
    allowedTypes.slice(0, 5)
  );
});

test("requires three languages and four content fields", async () => {
  await generateAiAdvice(["phone"]);

  const [, , schema] = getRequest();

  const translations =
    schema.properties.advice.items
      .properties.translations;

  assert.deepEqual(
    translations.required,
    ["en", "he", "ar"]
  );

  for (const language of ["en", "he", "ar"]) {
    assert.deepEqual(
      translations.properties[language].required,
      [
        "title",
        "explanation",
        "recommendation",
        "prevention",
      ]
    );

    assert.equal(
      translations.properties[language]
        .additionalProperties,
      false
    );
  }
});

test("does not include unsupported personal values in generation prompt", async () => {
  const privateValue = "SYNTHETIC_PRIVATE_VALUE";

  await generateAiAdvice([
    "phone",
    privateValue,
  ]);

  const [prompt] = getRequest();

  assert.ok(!prompt.includes(privateValue));

  assert.ok(
    prompt.includes(
      "Do not invent personal information"
    )
  );

  assert.ok(
    prompt.includes(
      "Do not request sensitive information"
    )
  );
});

test("returns the generation response from the transport", async () => {
  const response = {
    advice: [
      {
        type: "phone",
        translations: {
          en: english,
          he: translation,
          ar: translation,
        },
      },
    ],
  };

  requestAdvisorJson.mock.mockImplementation(
    async () => response
  );

  assert.deepEqual(
    await generateAiAdvice(["phone"]),
    response
  );
});

test("handles unavailable generation response", async () => {
  assert.equal(
    await generateAiAdvice(["phone"]),
    null
  );

  assert.equal(
    requestAdvisorJson.mock.callCount(),
    1
  );
});

// -----------------------------------------
// Translation repair input
// -----------------------------------------

test("rejects invalid repair input", async () => {
  for (const input of [
    null,
    undefined,
    {},
    "phone",
    [],
  ]) {
    assert.equal(
      await repairAiTranslations(input),
      null
    );
  }

  assert.equal(
    requestAdvisorJson.mock.callCount(),
    0
  );
});

test("rejects unsupported repair categories", async () => {
  assert.equal(
    await repairAiTranslations([
      repairItem("unknown_type"),
    ]),
    null
  );

  assert.equal(
    requestAdvisorJson.mock.callCount(),
    0
  );
});

test("rejects incomplete English source content", async () => {
  const incomplete = {
    title: "Title only",
  };

  assert.equal(
    await repairAiTranslations([
      repairItem("phone", ["he"], incomplete),
    ]),
    null
  );

  assert.equal(
    requestAdvisorJson.mock.callCount(),
    0
  );
});

test("rejects empty and oversized English content", async () => {
  for (const title of [
    "",
    "   ",
    "x".repeat(2001),
    123,
  ]) {
    assert.equal(
      await repairAiTranslations([
        repairItem(
          "phone",
          ["he"],
          { ...english, title }
        ),
      ]),
      null
    );
  }

  assert.equal(
    requestAdvisorJson.mock.callCount(),
    0
  );
});

test("accepts only Hebrew and Arabic repair languages", async () => {
  await repairAiTranslations([
    repairItem("phone", [
      "he",
      "en",
      "ar",
      "fr",
      "he",
    ]),
  ]);

  const [prompt, name, schema] = getRequest();

  assert.equal(
    name,
    "privacy_advice_repair"
  );

  assert.deepEqual(
    getRepairInput(prompt)[0].languages,
    ["he", "ar"]
  );

  assert.deepEqual(
    schema.properties.repairs.items
      .properties.language.enum,
    ["he", "ar"]
  );
});

test("skips repair when no supported languages remain", async () => {
  assert.equal(
    await repairAiTranslations([
      repairItem("phone", ["en", "fr"]),
    ]),
    null
  );

  assert.equal(
    requestAdvisorJson.mock.callCount(),
    0
  );
});

test("removes duplicate repair categories", async () => {
  await repairAiTranslations([
    repairItem("phone", ["he"]),
    repairItem("phone", ["ar"]),
  ]);

  const [prompt] = getRequest();

  assert.deepEqual(
    getRepairInput(prompt),
    [
      repairItem("phone", ["he"]),
    ]
  );
});

test("limits repair to five categories", async () => {
  assert.ok(allowedTypes.length >= 6);

  await repairAiTranslations(
    allowedTypes
      .slice(0, 6)
      .map(type => repairItem(type))
  );

  const [prompt] = getRequest();

  assert.equal(
    getRepairInput(prompt).length,
    5
  );
});

test("removes extra fields from repair input", async () => {
  const item = {
    ...repairItem(),
    image: "SYNTHETIC_IMAGE_DATA",
    detectedValue: "SYNTHETIC_PRIVATE_VALUE",
    english: {
      ...english,
      title: "  Protect your privacy  ",
      status: "approved",
      extra: "SYNTHETIC_EXTRA_DATA",
    },
  };

  await repairAiTranslations([item]);

  const [prompt] = getRequest();

  assert.deepEqual(
    getRepairInput(prompt),
    [repairItem()]
  );

  assert.ok(
    !prompt.includes("SYNTHETIC_IMAGE_DATA")
  );

  assert.ok(
    !prompt.includes("SYNTHETIC_PRIVATE_VALUE")
  );

  assert.ok(
    !prompt.includes("SYNTHETIC_EXTRA_DATA")
  );
});

// -----------------------------------------
// Translation repair output
// -----------------------------------------

test("returns valid requested translations", async () => {
  const response = {
    repairs: [
      repairResult("phone", "he"),
      repairResult("phone", "ar"),
    ],
  };

  requestAdvisorJson.mock.mockImplementation(
    async () => response
  );

  assert.deepEqual(
    await repairAiTranslations([
      repairItem(),
    ]),
    response
  );
});

test("ignores unrequested categories and languages", async () => {
  requestAdvisorJson.mock.mockImplementation(
    async () => ({
      repairs: [
        repairResult("phone", "he"),
        repairResult("phone", "ar"),
        repairResult("phone", "en"),
        repairResult("address", "he"),
      ],
    })
  );

  assert.deepEqual(
    await repairAiTranslations([
      repairItem("phone", ["he"]),
    ]),
    {
      repairs: [
        repairResult("phone", "he"),
      ],
    }
  );
});

test("rejects duplicate translation results", async () => {
  requestAdvisorJson.mock.mockImplementation(
    async () => ({
      repairs: [
        repairResult("phone", "he"),
        repairResult("phone", "he"),
        repairResult("phone", "ar"),
      ],
    })
  );

  assert.deepEqual(
    await repairAiTranslations([
      repairItem(),
    ]),
    {
      repairs: [
        repairResult("phone", "ar"),
      ],
    }
  );
});

test("rejects incomplete and invalid translations", async () => {
  requestAdvisorJson.mock.mockImplementation(
    async () => ({
      repairs: [
        repairResult("phone", "he", {
          title: "Incomplete",
        }),
        repairResult("phone", "ar", {
          ...translation,
          title: "x".repeat(2001),
        }),
      ],
    })
  );

  assert.deepEqual(
    await repairAiTranslations([
      repairItem(),
    ]),
    { repairs: [] }
  );
});

test("normalizes repaired content and removes extra fields", async () => {
  requestAdvisorJson.mock.mockImplementation(
    async () => ({
      repairs: [
        repairResult("phone", "he", {
          ...translation,
          title: "  Translated title  ",
          status: "approved",
          extra: "Unexpected field",
        }),
      ],
    })
  );

  assert.deepEqual(
    await repairAiTranslations([
      repairItem("phone", ["he"]),
    ]),
    {
      repairs: [
        repairResult("phone", "he"),
      ],
    }
  );
});

test("does not modify the original English recommendation", async () => {
  const source = { ...english };
  const original = { ...source };

  requestAdvisorJson.mock.mockImplementation(
    async () => ({
      repairs: [
        repairResult("phone", "he"),
        repairResult("phone", "en"),
      ],
    })
  );

  const result = await repairAiTranslations([
    repairItem("phone", ["he"], source),
  ]);

  assert.deepEqual(source, original);

  assert.deepEqual(result, {
    repairs: [
      repairResult("phone", "he"),
    ],
  });
});

test("handles missing or malformed repair responses", async () => {
  for (const response of [
    null,
    {},
    { repairs: null },
    { repairs: "invalid" },
  ]) {
    requestAdvisorJson.mock.mockImplementation(
      async () => response
    );

    assert.equal(
      await repairAiTranslations([
        repairItem(),
      ]),
      null
    );
  }
});

test("allows partial repair results", async () => {
  requestAdvisorJson.mock.mockImplementation(
    async () => ({
      repairs: [
        repairResult("phone", "he"),
      ],
    })
  );

  assert.deepEqual(
    await repairAiTranslations([
      repairItem("phone", ["he", "ar"]),
    ]),
    {
      repairs: [
        repairResult("phone", "he"),
      ],
    }
  );
});