/**
 * Privacy Advisor Cache Service tests.
 *
 * Tests database reads, recommendation storage,
 * verified content protection and concurrent updates.
 *
 * No real MongoDB connection is used.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import AdvisorTip from "../src/models/AdvisorTip.js";

import {
  getCachedAdvice,
  getStoredAdvice,
  saveAdvice,
} from "../src/services/advisorCacheService.js";

const content = {
  title: "Protect your privacy",
  explanation: "Personal information may be exposed.",
  recommendation: "Hide sensitive details.",
  prevention: "Review photos before sharing.",
};

function translation(
  status = "ai_verified",
  overrides = {}
) {
  return {
    ...content,
    status,
    verifiedAt: null,
    verificationNotes: "",
    ...overrides,
  };
}

function translations() {
  return {
    en: translation(),
    he: translation(),
    ar: translation(),
  };
}

function record(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(),
    type: "phone",
    translations: translations(),
    source: "ai",
    version: 1,
    updatedAt: new Date(),
    ...overrides,
  };
}

// Simulate database availability and block real queries.
function setup(t, connected = true) {
  const originalDescriptor =
    Object.getOwnPropertyDescriptor(
      mongoose.connection,
      "readyState"
    );

  Object.defineProperty(
    mongoose.connection,
    "readyState",
    {
      configurable: true,
      value: connected ? 1 : 0,
    }
  );

  t.after(() => {
    if (originalDescriptor) {
      Object.defineProperty(
        mongoose.connection,
        "readyState",
        originalDescriptor
      );
    } else {
      delete mongoose.connection.readyState;
    }
  });

  const find = t.mock.method(
    AdvisorTip,
    "find",
    () => {
      throw new Error("Unexpected database read");
    }
  );

  const findOne = t.mock.method(
    AdvisorTip,
    "findOne",
    () => {
      throw new Error("Unexpected database read");
    }
  );

  const update = t.mock.method(
    AdvisorTip,
    "findOneAndUpdate",
    async () => {
      throw new Error("Unexpected database write");
    }
  );

  return { find, findOne, update };
}

// Simulate Mongoose query chaining.
function query(t, result) {
  const chain = {
    maxTimeMS: t.mock.fn(() => chain),
    lean: t.mock.fn(async () => result),
  };

  return chain;
}

// -----------------------------------------
// Database availability
// -----------------------------------------

test("offline cache returns no recommendations", async t => {
  const db = setup(t, false);

  assert.deepEqual(
    await getCachedAdvice(["phone"], "he"),
    []
  );

  assert.equal(db.find.mock.callCount(), 0);
});

test("offline stored advice returns null", async t => {
  const db = setup(t, false);

  assert.equal(
    await getStoredAdvice(["phone"]),
    null
  );

  assert.equal(db.find.mock.callCount(), 0);
});

test("offline save skips database operations", async t => {
  const db = setup(t, false);

  assert.equal(
    await saveAdvice("phone", translations()),
    null
  );

  assert.equal(db.findOne.mock.callCount(), 0);
  assert.equal(db.update.mock.callCount(), 0);
});

// -----------------------------------------
// Cached advice reads
// -----------------------------------------

test("rejects invalid cache requests", async t => {
  const db = setup(t);

  for (const [types, language] of [
    [null, "he"],
    ["phone", "he"],
    [[], "he"],
    [["phone"], "fr"],
  ]) {
    assert.deepEqual(
      await getCachedAdvice(types, language),
      []
    );
  }

  assert.equal(db.find.mock.callCount(), 0);
});

test("returns verified recommendations", async t => {
  const db = setup(t);

  db.find.mock.mockImplementation(
    () => query(t, [record()])
  );

  assert.deepEqual(
    await getCachedAdvice(["phone"], "he"),
    [
      {
        type: "phone",
        ...content,
      },
    ]
  );
});

test("supports approved recommendations", async t => {
  const db = setup(t);

  const existing = record({
    translations: {
      en: translation("approved"),
      he: translation("approved"),
    },
  });

  db.find.mock.mockImplementation(
    () => query(t, [existing])
  );

  assert.equal(
    (await getCachedAdvice(["phone"], "he")).length,
    1
  );
});

test("queries only requested types with a time limit", async t => {
  const db = setup(t);
  const chain = query(t, []);

  db.find.mock.mockImplementation(
    () => chain
  );

  await getCachedAdvice(
    ["phone", "address"],
    "he"
  );

  assert.deepEqual(
    db.find.mock.calls[0].arguments,
    [
      {
        type: {
          $in: ["phone", "address"],
        },
      },
    ]
  );

  assert.deepEqual(
    chain.maxTimeMS.mock.calls[0].arguments,
    [2000]
  );

  assert.equal(chain.lean.mock.callCount(), 1);
});

for (const status of ["pending", "rejected"]) {
  test(`does not display ${status} translations`, async t => {
    const db = setup(t);

    db.find.mock.mockImplementation(
      () => query(t, [
        record({
          translations: {
            en: translation(),
            he: translation(status),
          },
        }),
      ])
    );

    assert.deepEqual(
      await getCachedAdvice(["phone"], "he"),
      []
    );
  });
}

test("requires a verified English source", async t => {
  const db = setup(t);

  db.find.mock.mockImplementation(
    () => query(t, [
      record({
        translations: {
          en: translation("pending"),
          he: translation(),
        },
      }),
    ])
  );

  assert.deepEqual(
    await getCachedAdvice(["phone"], "he"),
    []
  );
});

test("does not display missing translations", async t => {
  const db = setup(t);

  db.find.mock.mockImplementation(
    () => query(t, [
      record({
        translations: {
          en: translation(),
        },
      }),
    ])
  );

  assert.deepEqual(
    await getCachedAdvice(["phone"], "ar"),
    []
  );
});

test("rejects malformed verified translations", async t => {
  const db = setup(t);

  db.find.mock.mockImplementation(
    () => query(t, [
      record({
        translations: {
          en: translation(),
          he: translation("ai_verified", {
            title: "   ",
          }),
        },
      }),
    ])
  );

  assert.deepEqual(
    await getCachedAdvice(["phone"], "he"),
    []
  );
});

test("rejects oversized cached content", async t => {
  const db = setup(t);

  db.find.mock.mockImplementation(
    () => query(t, [
      record({
        translations: {
          en: translation(),
          he: translation("ai_verified", {
            title: "x".repeat(2001),
          }),
        },
      }),
    ])
  );

  assert.deepEqual(
    await getCachedAdvice(["phone"], "he"),
    []
  );
});

test("rejects malformed English source content", async t => {
  const db = setup(t);

  db.find.mock.mockImplementation(
    () => query(t, [
      record({
        translations: {
          en: translation("approved", {
            explanation: "",
          }),
          he: translation(),
        },
      }),
    ])
  );

  assert.deepEqual(
    await getCachedAdvice(["phone"], "he"),
    []
  );
});

test("returns only public recommendation fields", async t => {
  const db = setup(t);

  db.find.mock.mockImplementation(
    () => query(t, [
      record({
        translations: {
          en: translation(),
          he: translation("approved", {
            verificationNotes: "Internal notes",
            extra: "Unexpected data",
          }),
        },
      }),
    ])
  );

  assert.deepEqual(
    await getCachedAdvice(["phone"], "he"),
    [
      {
        type: "phone",
        ...content,
      },
    ]
  );
});

test("handles cache read failures", async t => {
  const db = setup(t);

  db.find.mock.mockImplementation(() => {
    throw new Error("Simulated database failure");
  });

  assert.deepEqual(
    await getCachedAdvice(["phone"], "he"),
    []
  );
});

// -----------------------------------------
// Stored advice reads
// -----------------------------------------

test("returns complete stored documents", async t => {
  const db = setup(t);
  const existing = record();

  db.find.mock.mockImplementation(
    () => query(t, [existing])
  );

  assert.deepEqual(
    await getStoredAdvice(["phone"]),
    [existing]
  );
});

test("empty stored advice request skips database", async t => {
  const db = setup(t);

  assert.deepEqual(
    await getStoredAdvice([]),
    []
  );

  assert.equal(db.find.mock.callCount(), 0);
});

test("distinguishes missing records from database failures", async t => {
  const db = setup(t);

  db.find.mock.mockImplementation(
    () => query(t, [])
  );

  assert.deepEqual(
    await getStoredAdvice(["phone"]),
    []
  );

  db.find.mock.mockImplementation(() => {
    throw new Error("Simulated database failure");
  });

  assert.equal(
    await getStoredAdvice(["phone"]),
    null
  );
});

// -----------------------------------------
// New recommendation storage
// -----------------------------------------

test("inserts new advice without overwriting existing records", async t => {
  const db = setup(t);
  const saved = record();

  db.findOne.mock.mockImplementation(
    () => query(t, null)
  );

  db.update.mock.mockImplementation(
    async () => saved
  );

  assert.equal(
    await saveAdvice("phone", translations()),
    saved
  );

  const [filter, update, options] =
    db.update.mock.calls[0].arguments;

  assert.deepEqual(filter, {
    type: "phone",
  });

  assert.equal(update.$setOnInsert.type, "phone");
  assert.equal(update.$setOnInsert.source, "ai");
  assert.equal(update.$setOnInsert.version, 1);

  assert.deepEqual(
    update.$setOnInsert.translations,
    translations()
  );

  assert.equal(update.$set, undefined);
  assert.equal(options.upsert, true);
  assert.equal(options.new, true);
  assert.equal(options.runValidators, true);
  assert.equal(options.maxTimeMS, 2000);
});

test("rejects verified translations without verified English", async t => {
  const db = setup(t);

  assert.equal(
    await saveAdvice("phone", {
      en: translation("pending"),
      he: translation("ai_verified"),
    }),
    null
  );

  assert.equal(db.findOne.mock.callCount(), 0);
  assert.equal(db.update.mock.callCount(), 0);
});

test("rejects missing English source", async t => {
  const db = setup(t);

  assert.equal(
    await saveAdvice("phone", {
      he: translation(),
    }),
    null
  );

  assert.equal(db.update.mock.callCount(), 0);
});

test("rejects invalid translation status", async t => {
  const db = setup(t);

  assert.equal(
    await saveAdvice("phone", {
      en: translation("invalid_status"),
    }),
    null
  );

  assert.equal(db.update.mock.callCount(), 0);
});

test("rejects invalid recommendation source", async t => {
  const db = setup(t);

  assert.equal(
    await saveAdvice(
      "phone",
      translations(),
      "invalid_source"
    ),
    null
  );

  assert.equal(db.update.mock.callCount(), 0);
});

test("allows storing pending recommendations", async t => {
  const db = setup(t);

  db.findOne.mock.mockImplementation(
    () => query(t, null)
  );

  db.update.mock.mockImplementation(
    async () => record()
  );

  await saveAdvice("phone", {
    en: translation("pending"),
    he: translation("pending"),
  });

  const [, update] =
    db.update.mock.calls[0].arguments;

  assert.equal(
    update.$setOnInsert.translations.en.status,
    "pending"
  );

  assert.equal(
    update.$setOnInsert.translations.he.status,
    "pending"
  );
});

// -----------------------------------------
// Protect existing verified content
// -----------------------------------------

for (const status of ["approved", "ai_verified"]) {
  test(`preserves existing ${status} translations`, async t => {
    const db = setup(t);

    const existing = record({
      translations: {
        en: translation(status),
        he: translation(status),
      },
    });

    db.findOne.mock.mockImplementation(
      () => query(t, existing)
    );

    const result = await saveAdvice("phone", {
      en: translation(),
      he: translation("ai_verified", {
        title: "Replacement title",
      }),
    });

    assert.equal(result, existing);
    assert.equal(db.update.mock.callCount(), 0);
  });
}

test("protects verified English from replacement", async t => {
  const db = setup(t);
  const existing = record();

  db.findOne.mock.mockImplementation(
    () => query(t, existing)
  );

  const result = await saveAdvice("phone", {
    en: translation("ai_verified", {
      title: "Different English source",
    }),
    he: translation(),
  });

  assert.equal(result, existing);
  assert.equal(db.update.mock.callCount(), 0);
});

test("preserves valid pending English content", async t => {
  const db = setup(t);

  const existing = record({
    translations: {
      en: translation("pending"),
    },
  });

  db.findOne.mock.mockImplementation(
    () => query(t, existing)
  );

  const result = await saveAdvice("phone", {
    en: translation("ai_verified", {
      title: "Different English source",
    }),
  });

  assert.equal(result, existing);
  assert.equal(db.update.mock.callCount(), 0);
});

// -----------------------------------------
// Translation repairs
// -----------------------------------------

test("adds missing verified translations", async t => {
  const db = setup(t);

  const existing = record({
    translations: {
      en: translation("approved"),
    },
  });

  db.findOne.mock.mockImplementation(
    () => query(t, existing)
  );

  db.update.mock.mockImplementation(
    async () => record()
  );

  await saveAdvice("phone", {
    en: translation(),
    he: translation(),
  });

  const [, update] =
    db.update.mock.calls[0].arguments;

  assert.deepEqual(update.$set, {
    "translations.he": translation(),
  });

  assert.deepEqual(update.$inc, {
    version: 1,
  });
});

test("replaces rejected translations with verified repairs", async t => {
  const db = setup(t);

  const existing = record({
    translations: {
      en: translation(),
      he: translation("rejected"),
    },
  });

  db.findOne.mock.mockImplementation(
    () => query(t, existing)
  );

  db.update.mock.mockImplementation(
    async () => record()
  );

  const repaired = translation("ai_verified", {
    title: "Repaired translation",
  });

  await saveAdvice("phone", {
    en: translation(),
    he: repaired,
  });

  const [, update] =
    db.update.mock.calls[0].arguments;

  assert.deepEqual(update.$set, {
    "translations.he": repaired,
  });
});

test("does not replace pending content with unrelated pending content", async t => {
  const db = setup(t);

  const existing = record({
    translations: {
      en: translation(),
      he: translation("pending"),
    },
  });

  db.findOne.mock.mockImplementation(
    () => query(t, existing)
  );

  const result = await saveAdvice("phone", {
    en: translation(),
    he: translation("pending", {
      title: "Unrelated replacement",
    }),
  });

  assert.equal(result, existing);
  assert.equal(db.update.mock.callCount(), 0);
});

test("records rejected validation for unchanged content", async t => {
  const db = setup(t);

  const existing = record({
    translations: {
      en: translation(),
      he: translation("pending"),
    },
  });

  db.findOne.mock.mockImplementation(
    () => query(t, existing)
  );

  db.update.mock.mockImplementation(
    async () => record()
  );

  await saveAdvice("phone", {
    en: translation(),
    he: translation("rejected"),
  });

  const [, update] =
    db.update.mock.calls[0].arguments;

  assert.equal(
    update.$set["translations.he"].status,
    "rejected"
  );
});

test("stores missing pending translations", async t => {
  const db = setup(t);

  const existing = record({
    translations: {
      en: translation(),
    },
  });

  db.findOne.mock.mockImplementation(
    () => query(t, existing)
  );

  db.update.mock.mockImplementation(
    async () => record()
  );

  await saveAdvice("phone", {
    en: translation(),
    ar: translation("pending"),
  });

  const [, update] =
    db.update.mock.calls[0].arguments;

  assert.equal(
    update.$set["translations.ar"].status,
    "pending"
  );
});

test("replaces rejected English when no verified content exists", async t => {
  const db = setup(t);

  const existing = record({
    translations: {
      en: translation("rejected"),
      he: translation("rejected"),
    },
  });

  db.findOne.mock.mockImplementation(
    () => query(t, existing)
  );

  db.update.mock.mockImplementation(
    async () => record()
  );

  const replacement = {
    en: translation("ai_verified", {
      title: "Corrected English advice",
    }),
    he: translation(),
  };

  await saveAdvice("phone", replacement);

  const [, update] =
    db.update.mock.calls[0].arguments;

  assert.deepEqual(
    update.$set.translations,
    replacement
  );

  assert.deepEqual(update.$inc, {
    version: 1,
  });
});

test("does not replace rejected English with unverified content", async t => {
  const db = setup(t);

  const existing = record({
    translations: {
      en: translation("rejected"),
    },
  });

  db.findOne.mock.mockImplementation(
    () => query(t, existing)
  );

  const result = await saveAdvice("phone", {
    en: translation("pending", {
      title: "Unverified replacement",
    }),
  });

  assert.equal(result, existing);
  assert.equal(db.update.mock.callCount(), 0);
});

// -----------------------------------------
// Concurrent update protection
// -----------------------------------------

test("uses document version and timestamp for updates", async t => {
  const db = setup(t);

  const existing = record({
    version: 4,
    translations: {
      en: translation(),
    },
  });

  db.findOne.mock.mockImplementation(
    () => query(t, existing)
  );

  db.update.mock.mockImplementation(
    async () => record()
  );

  await saveAdvice("phone", {
    en: translation(),
    he: translation(),
  });

  const [filter, update, options] =
    db.update.mock.calls[0].arguments;

  assert.deepEqual(filter, {
    _id: existing._id,
    version: 4,
    updatedAt: existing.updatedAt,
  });

  assert.deepEqual(update.$inc, {
    version: 1,
  });

  assert.equal(options.runValidators, true);
  assert.equal(options.maxTimeMS, 2000);
  assert.notEqual(options.upsert, true);
});

test("does not retry a conflicting concurrent update", async t => {
  const db = setup(t);

  const existing = record({
    translations: {
      en: translation(),
    },
  });

  db.findOne.mock.mockImplementation(
    () => query(t, existing)
  );

  // Simulate a changed version in the database.
  db.update.mock.mockImplementation(
    async () => null
  );

  assert.equal(
    await saveAdvice("phone", {
      en: translation(),
      he: translation(),
    }),
    null
  );

  assert.equal(db.update.mock.callCount(), 1);
});

test("handles database write failures safely", async t => {
  const db = setup(t);

  db.findOne.mock.mockImplementation(
    () => query(t, null)
  );

  db.update.mock.mockImplementation(async () => {
    throw new Error("Simulated write failure");
  });

  assert.equal(
    await saveAdvice("phone", translations()),
    null
  );

  assert.equal(db.update.mock.callCount(), 1);
});
test("rejects oversized content at model level", async t => {
  const db = setup(t);

  const result = await saveAdvice("phone", {
    en: translation("ai_verified", {
      title: "x".repeat(2001),
    }),
  });

  assert.equal(result, null);
  assert.equal(db.findOne.mock.callCount(), 0);
  assert.equal(db.update.mock.callCount(), 0);
});