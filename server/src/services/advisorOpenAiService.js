/**
 * Shared OpenAI service for the Privacy Advisor.
 *
 * Supports configurable rate limits, concurrency limits,
 * timeouts, output limits and failure cooldown.
 */

import OpenAI from "openai";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

let client = null;
let activeRequests = 0;
let cooldownUntil = 0;
let requestHistory = [];

// Read a positive integer from environment variables.
// Invalid values fall back to safe defaults.
function readPositiveInteger(name, fallback, maximum) {
  const rawValue = process.env[name]?.trim();

  if (!rawValue || !/^\d+$/.test(rawValue)) {
    return fallback;
  }

  const value = Number(rawValue);

  if (
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > maximum
  ) {
    return fallback;
  }

  return value;
}

// Read configurable AI usage limits.
function getConfig() {
  return {
    timeoutMs: readPositiveInteger(
      "ADVISOR_AI_TIMEOUT_MS",
      30000,
      120000
    ),

    maxConcurrentRequests: readPositiveInteger(
      "ADVISOR_AI_MAX_CONCURRENT",
      2,
      10
    ),

    maxRequestsPerMinute: readPositiveInteger(
      "ADVISOR_AI_REQUESTS_PER_MINUTE",
      15,
      120
    ),

    maxRequestsPerHour: readPositiveInteger(
      "ADVISOR_AI_REQUESTS_PER_HOUR",
      100,
      1000
    ),

    maxOutputTokens: readPositiveInteger(
      "ADVISOR_AI_MAX_OUTPUT_TOKENS",
      8000,
      16000
    ),

    failureCooldownMs: readPositiveInteger(
      "ADVISOR_AI_COOLDOWN_MS",
      60000,
      600000
    ),
  };
}

// Initialize the client only when AI is enabled.
function getClient() {
  const provider = process.env.ADVISOR_AI_PROVIDER;
  const apiKey = process.env.OPENAI_API_KEY?.trim();

  if (provider !== "openai" || !apiKey) {
    return null;
  }

  if (!client) {
    client = new OpenAI({
      apiKey,
      maxRetries: 0,
    });
  }

  return client;
}

// Remove expired request timestamps.
function cleanRequestHistory(now) {
  requestHistory = requestHistory.filter(
    (timestamp) => now - timestamp < HOUR_MS
  );
}

// Check whether another external request is allowed.
function canStartRequest(now, config) {
  cleanRequestHistory(now);

  if (now < cooldownUntil) {
    return false;
  }

  if (
    activeRequests >= config.maxConcurrentRequests
  ) {
    return false;
  }

  if (
    requestHistory.length >= config.maxRequestsPerHour
  ) {
    return false;
  }

  const requestsLastMinute = requestHistory.filter(
    (timestamp) => now - timestamp < MINUTE_MS
  ).length;

  return (
    requestsLastMinute < config.maxRequestsPerMinute
  );
}

// Temporarily pause requests after a provider failure.
function activateCooldown(config) {
  cooldownUntil = Math.max(
    cooldownUntil,
    Date.now() + config.failureCooldownMs
  );
}

/**
 * Shared service for generating, repairing
 * and validating privacy recommendations.
 */
export async function requestAdvisorJson(
  prompt,
  schemaName,
  schema
) {
  let requestStarted = false;

  const config = getConfig();

  try {
    const openai = getClient();

    if (!openai) {
      return null;
    }

    const model =
      process.env.ADVISOR_OPENAI_MODEL?.trim() ||
      process.env.OPENAI_MODEL?.trim();

    if (!model) {
      return null;
    }

    const now = Date.now();

    // Enforce AI usage limits.
    if (!canStartRequest(now, config)) {
      return null;
    }

    activeRequests++;
    requestHistory.push(now);
    requestStarted = true;

    const response = await openai.responses.create(
      {
        model,
        store: false,
        input: prompt,

        max_output_tokens: config.maxOutputTokens,

        text: {
          format: {
            type: "json_schema",
            name: schemaName,
            schema,
            strict: true,
          },
        },
      },
      {
        timeout: config.timeoutMs,
      }
    );

    if (
      response.status !== "completed" ||
      response.error ||
      typeof response.output_text !== "string"
    ) {
      activateCooldown(config);
      return null;
    }

    return JSON.parse(response.output_text);

  } catch {
    if (requestStarted) {
      activateCooldown(config);
    }

    // Do not expose provider errors or request data.
    console.warn("Advisor AI request failed");

    return null;

  } finally {
    // Always release the request slot.
    if (requestStarted) {
      activeRequests--;
    }
  }
}