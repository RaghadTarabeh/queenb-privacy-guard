/**
 * Privacy Advisor OpenAI Service tests.
 *
 * Tests configuration, request limits, concurrency,
 * provider failures and privacy settings.
 *
 * No real API calls are made.
 */

import { test, mock } from "node:test";
import assert from "node:assert/strict";

// Block external network requests.
globalThis.fetch = () => {
  throw new Error("Network blocked");
};

// Mock provider response.
const validResponse = {
  status: "completed",
  output_text: JSON.stringify({
    advice: [],
  }),
};

const create = mock.fn(
  async () => validResponse
);

const initializeClient = mock.fn();

class MockOpenAI {
  constructor(options) {
    initializeClient(options);

    this.responses = {
      create,
    };
  }
}

// Replace the real OpenAI SDK.
mock.module("openai", {
  exports: {
    default: MockOpenAI,
  },
});

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["advice"],
  properties: {
    advice: {
      type: "array",
      items: {
        type: "string",
      },
    },
  },
};

const environmentKeys = [
  "ADVISOR_AI_PROVIDER",
  "OPENAI_API_KEY",
  "OPENAI_MODEL",
  "ADVISOR_OPENAI_MODEL",
  "ADVISOR_AI_TIMEOUT_MS",
  "ADVISOR_AI_MAX_CONCURRENT",
  "ADVISOR_AI_REQUESTS_PER_MINUTE",
  "ADVISOR_AI_REQUESTS_PER_HOUR",
  "ADVISOR_AI_MAX_OUTPUT_TOKENS",
  "ADVISOR_AI_COOLDOWN_MS",
];

// Isolate environment and service state for every test.
async function loadService(t, overrides = {}) {
  const original = Object.fromEntries(
    environmentKeys.map(key => [
      key,
      process.env[key],
    ])
  );

  t.after(() => {
    for (const key of environmentKeys) {
      if (original[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original[key];
      }
    }
  });

  for (const key of environmentKeys) {
    delete process.env[key];
  }

  const config = {
    ADVISOR_AI_PROVIDER: "openai",
    OPENAI_API_KEY: "mock-only",
    OPENAI_MODEL: "mock-model",
    ...overrides,
  };

  for (const [key, value] of Object.entries(config)) {
    if (value !== undefined) {
      process.env[key] = String(value);
    }
  }

  create.mock.resetCalls();
  initializeClient.mock.resetCalls();

  create.mock.mockImplementation(
    async () => validResponse
  );

  t.mock.timers.enable({
    apis: ["Date"],
    now: 1000000,
  });

  const { requestAdvisorJson } = await import(
    `../src/services/advisorOpenAiService.js?test=${encodeURIComponent(t.name)}`
  );

  return () =>
    requestAdvisorJson(
      "Generate generic privacy advice",
      "privacy_advice",
      schema
    );
}

// 1. Disabled provider.
test("does not call AI when provider is disabled", async t => {
  const request = await loadService(t, {
    ADVISOR_AI_PROVIDER: "none",
  });

  assert.equal(await request(), null);
  assert.equal(create.mock.callCount(), 0);
  assert.equal(initializeClient.mock.callCount(), 0);
});

// 2. Missing API key.
test("does not call AI without an API key", async t => {
  const request = await loadService(t, {
    OPENAI_API_KEY: undefined,
  });

  assert.equal(await request(), null);
  assert.equal(create.mock.callCount(), 0);
  assert.equal(initializeClient.mock.callCount(), 0);
});

// 3. Empty API key.
test("rejects whitespace-only API key", async t => {
  const request = await loadService(t, {
    OPENAI_API_KEY: "   ",
  });

  assert.equal(await request(), null);
  assert.equal(create.mock.callCount(), 0);
});

// 4. Missing model.
test("does not call AI without a configured model", async t => {
  const request = await loadService(t, {
    OPENAI_MODEL: undefined,
  });

  assert.equal(await request(), null);
  assert.equal(create.mock.callCount(), 0);
});

// 5. Successful response.
test("parses a successful JSON response", async t => {
  const request = await loadService(t);

  assert.deepEqual(await request(), {
    advice: [],
  });

  assert.equal(create.mock.callCount(), 1);
});

// 6. Privacy and request settings.
test("uses privacy settings and strict JSON schema", async t => {
  const request = await loadService(t);

  await request();

  const [body, options] =
    create.mock.calls[0].arguments;

  assert.equal(body.store, false);
  assert.equal(body.model, "mock-model");
  assert.equal(body.max_output_tokens, 8000);
  assert.equal(options.timeout, 30000);

  assert.equal(
    body.input,
    "Generate generic privacy advice"
  );

  assert.deepEqual(body.text.format, {
    type: "json_schema",
    name: "privacy_advice",
    schema,
    strict: true,
  });

  const [clientOptions] =
    initializeClient.mock.calls[0].arguments;

  assert.equal(clientOptions.maxRetries, 0);
  assert.equal(clientOptions.apiKey, "mock-only");
});

// 7. Dedicated Advisor model.
test("prefers the dedicated Advisor model", async t => {
  const request = await loadService(t, {
    ADVISOR_OPENAI_MODEL: "advisor-model",
  });

  await request();

  const [body] =
    create.mock.calls[0].arguments;

  assert.equal(body.model, "advisor-model");
});

// 8. Custom timeout and output limit.
test("supports configurable request settings", async t => {
  const request = await loadService(t, {
    ADVISOR_AI_TIMEOUT_MS: 10000,
    ADVISOR_AI_MAX_OUTPUT_TOKENS: 4000,
  });

  await request();

  const [body, options] =
    create.mock.calls[0].arguments;

  assert.equal(body.max_output_tokens, 4000);
  assert.equal(options.timeout, 10000);
});

// 9. Invalid configuration.
test("invalid settings fall back to defaults", async t => {
  const request = await loadService(t, {
    ADVISOR_AI_TIMEOUT_MS: "-100",
    ADVISOR_AI_MAX_OUTPUT_TOKENS: "invalid",
  });

  await request();

  const [body, options] =
    create.mock.calls[0].arguments;

  assert.equal(body.max_output_tokens, 8000);
  assert.equal(options.timeout, 30000);
});

// 10. Client reuse.
test("reuses the OpenAI client", async t => {
  const request = await loadService(t);

  await request();
  await request();

  assert.equal(create.mock.callCount(), 2);
  assert.equal(initializeClient.mock.callCount(), 1);
});

// 11. Per-minute request limit.
test("enforces the per-minute request limit", async t => {
  const request = await loadService(t, {
    ADVISOR_AI_REQUESTS_PER_MINUTE: 2,
  });

  assert.notEqual(await request(), null);
  assert.notEqual(await request(), null);
  assert.equal(await request(), null);

  assert.equal(create.mock.callCount(), 2);

  t.mock.timers.tick(59999);

  assert.equal(await request(), null);

  t.mock.timers.tick(1);

  assert.notEqual(await request(), null);
  assert.equal(create.mock.callCount(), 3);
});

// 12. Per-hour request limit.
test("enforces the per-hour request limit", async t => {
  const request = await loadService(t, {
    ADVISOR_AI_REQUESTS_PER_HOUR: 2,
  });

  assert.notEqual(await request(), null);
  assert.notEqual(await request(), null);

  t.mock.timers.tick(60000);

  assert.equal(await request(), null);
  assert.equal(create.mock.callCount(), 2);

  t.mock.timers.tick(3540000);

  assert.notEqual(await request(), null);
  assert.equal(create.mock.callCount(), 3);
});

// 13. Concurrent requests.
// 13. Concurrent requests.
test("limits concurrent AI requests", async t => {
  const request = await loadService(t, {
    ADVISOR_AI_MAX_CONCURRENT: 2,
  });

  const pendingRequests = [];

  create.mock.mockImplementation(
    () => new Promise(resolve => {
      pendingRequests.push(resolve);
    })
  );

  const first = request();
  const second = request();

  try {
    assert.equal(pendingRequests.length, 2);
    assert.equal(create.mock.callCount(), 2);

    // A third concurrent request must be blocked.
    assert.equal(await request(), null);
    assert.equal(create.mock.callCount(), 2);

  } finally {
    // Safely release all pending requests.
    for (const resolve of pendingRequests) {
      resolve(validResponse);
    }

    await Promise.all([first, second]);
  }

  // Restore immediate provider responses.
  create.mock.mockImplementation(
    async () => validResponse
  );

  // A new request should now be allowed.
  assert.notEqual(await request(), null);
  assert.equal(create.mock.callCount(), 3);
});
// 14. Provider failure and cooldown.
test("activates cooldown after provider failure", async t => {
  const request = await loadService(t);

  create.mock.mockImplementationOnce(async () => {
    throw new Error("Mock provider failure");
  });

  assert.equal(await request(), null);
  assert.equal(await request(), null);

  assert.equal(create.mock.callCount(), 1);

  t.mock.timers.tick(59999);

  assert.equal(await request(), null);

  t.mock.timers.tick(1);

  assert.notEqual(await request(), null);
  assert.equal(create.mock.callCount(), 2);
});

// 15. Configurable failure cooldown.
test("supports configurable failure cooldown", async t => {
  const request = await loadService(t, {
    ADVISOR_AI_COOLDOWN_MS: 1000,
  });

  create.mock.mockImplementationOnce(async () => {
    throw new Error("Mock provider failure");
  });

  assert.equal(await request(), null);

  t.mock.timers.tick(999);

  assert.equal(await request(), null);

  t.mock.timers.tick(1);

  assert.notEqual(await request(), null);
});

// 16-20. Invalid provider responses.
for (const [name, response] of [
  [
    "invalid JSON",
    {
      status: "completed",
      output_text: "{",
    },
  ],
  [
    "incomplete response",
    {
      status: "incomplete",
      output_text: "{}",
    },
  ],
  [
    "provider error",
    {
      status: "completed",
      error: { message: "Mock error" },
      output_text: "{}",
    },
  ],
  [
    "missing output",
    {
      status: "completed",
    },
  ],
  [
    "null response",
    null,
  ],
]) {
  test(`handles ${name} safely`, async t => {
    const request = await loadService(t);

    create.mock.mockImplementationOnce(
      async () => response
    );

    assert.equal(await request(), null);

    // Invalid responses activate cooldown.
    assert.equal(await request(), null);

    assert.equal(create.mock.callCount(), 1);

    t.mock.timers.tick(60000);

    // The service recovers after cooldown.
    assert.notEqual(await request(), null);

    assert.equal(create.mock.callCount(), 2);
  });
}