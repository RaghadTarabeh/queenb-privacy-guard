/**
 * Privacy Advisor Retry Service
 *
 * Prevents duplicate AI processing and repeated
 * attempts for the same privacy risk category.
 */

import {
  getAllowedFindingTypes,
} from "./riskService.js";

const allowedTypes = new Set(
  getAllowedFindingTypes()
);

const DEFAULT_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_COOLDOWN_MS = 24 * 60 * 60 * 1000;

const activeTypes = new Set();
const retryAfter = new Map();

// Read configurable retry cooldown.
function getCooldownMs() {
  const rawValue =
    process.env.ADVISOR_AI_RETRY_COOLDOWN_MS?.trim();

  if (!rawValue || !/^\d+$/.test(rawValue)) {
    return DEFAULT_COOLDOWN_MS;
  }

  const value = Number(rawValue);

  if (
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > MAX_COOLDOWN_MS
  ) {
    return DEFAULT_COOLDOWN_MS;
  }

  return value;
}

// Remove expired cooldown entries.
function cleanExpiredEntries(now) {
  for (const [type, expiresAt] of retryAfter) {
    if (expiresAt <= now) {
      retryAfter.delete(type);
    }
  }
}

// Reserve a risk category before AI processing.
export function tryStartAdvice(type) {
  if (!allowedTypes.has(type)) {
    return false;
  }

  const now = Date.now();

  cleanExpiredEntries(now);

  if (activeTypes.has(type)) {
    return false;
  }

  if ((retryAfter.get(type) || 0) > now) {
    return false;
  }

  activeTypes.add(type);

  return true;
}

// Release the category after processing.
export function finishAdvice(
  type,
  success = false
) {
  if (!activeTypes.delete(type)) {
    return;
  }

  if (success === true) {
    retryAfter.delete(type);
    return;
  }

  retryAfter.set(
    type,
    Date.now() + getCooldownMs()
  );
}