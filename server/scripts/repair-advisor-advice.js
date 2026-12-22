
import dotenv from "dotenv";
import mongoose from "mongoose";
import { fileURLToPath } from "node:url";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertValidation,} from "./advisor-repair-validation.js";
import {
  connectDB,
  isDBConnected,
} from "../src/config/db.js";

import AdvisorTip from "../src/models/AdvisorTip.js";

import {
  validateAdviceBatch,
} from "../src/services/advisorValidationService.js";

import {
  buildRepairCandidates,
} from "./advisor-repair-data.js";

dotenv.config({
  path: fileURLToPath(
    new URL("../.env", import.meta.url)
  ),
});

mongoose.set("autoIndex", false);
mongoose.set("autoCreate", false);

const TARGET_TYPES = ["landmark", "other", "device"];
const LANGUAGES = ["en", "he", "ar"];

const CONTENT_FIELDS = [
  "title",
  "explanation",
  "recommendation",
  "prevention",
];

const VERIFIED_STATUSES = [
  "approved",
  "ai_verified",
];

const mode = process.argv[2] || "--preview";

function isVerified(translation) {
  return VERIFIED_STATUSES.includes(
    translation?.status
  );
}

function assertContent(translation) {
  if (
    !translation ||
    !CONTENT_FIELDS.every(
      field =>
        typeof translation[field] === "string" &&
        translation[field].trim().length > 0 &&
        translation[field].length <= 2000
    )
  ) {
    throw new Error("Invalid translation content");
  }
}

function assertExpectedState(documents) {
  if (documents.has("landmark")) {
    throw new Error("Landmark already exists. Review required.");
  }

  const other = documents.get("other");
  const device = documents.get("device");

  if (!other || !device) {
    throw new Error("Expected records are missing");
  }

  if (other.version !== 1 || device.version !== 1) {
    throw new Error("Record versions have changed");
  }

  if (other.translations?.ar) {
    throw new Error("Other Arabic already exists");
  }

  for (const language of ["en", "he"]) {
    if (!isVerified(other.translations?.[language])) {
      throw new Error("Other source is not verified");
    }

    assertContent(other.translations[language]);
  }

  for (const language of LANGUAGES) {
    if (!isVerified(device.translations?.[language])) {
      throw new Error("Unexpected device status");
    }

    assertContent(device.translations[language]);
  }

  if (
    device.translations.en.title !== "Device details" ||
    device.translations.en.recommendation !==
      "Hide or crop out screens, labels, and other details before sharing."
  ) {
    throw new Error("Device content has changed");
  }
}


function verifiedTranslation(content) {
  return {
    ...content,
    status: "ai_verified",
    verifiedAt: new Date(),
    verificationNotes:
      "AI validation passed during targeted advisor repair",
  };
}

function verifiedTranslations(item) {
  return Object.fromEntries(
    LANGUAGES.map(language => [
      language,
      verifiedTranslation(item.translations[language]),
    ])
  );
}

function recordFilter(document) {
  return {
    _id: document._id,
    type: document.type,
    version: document.version,
    updatedAt: document.updatedAt,
  };
}

async function backupRecords(documents) {
  const directory = await mkdtemp(
    join(tmpdir(), "advisor-repair-")
  );

  const path = join(directory, "backup.json");

  await writeFile(
    path,
    JSON.stringify(
      {
        database: mongoose.connection.name,
        createdAt: new Date(),
        documents,
      },
      null,
      2
    ),
    { encoding: "utf8", flag: "wx" }
  );

  console.log("Backup saved:", path);
}

async function applyRepair(documents, candidates) {
  const candidatesByType = new Map(
    candidates.map(item => [item.type, item])
  );

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const landmark = candidatesByType.get("landmark");
      const other = candidatesByType.get("other");
      const device = candidatesByType.get("device");

      const existingLandmark = await AdvisorTip
        .findOne({ type: "landmark" })
        .session(session);

      if (existingLandmark) {
        throw new Error("Landmark already exists");
      }

      await AdvisorTip.create(
        [{
          type: "landmark",
          translations: verifiedTranslations(landmark),
          source: "static",
          version: 1,
        }],
        { session }
      );

      const otherResult = await AdvisorTip.updateOne(
        {
          ...recordFilter(documents.get("other")),
          "translations.ar": { $exists: false },
        },
        {
          $set: {
            "translations.ar": verifiedTranslation(
              other.translations.ar
            ),
          },
          $inc: { version: 1 },
        },
        {
          session,
          runValidators: true,
        }
      );

      if (otherResult.modifiedCount !== 1) {
        throw new Error("Other record changed");
      }

      const deviceResult = await AdvisorTip.updateOne(
        recordFilter(documents.get("device")),
        {
          $set: {
            translations: verifiedTranslations(device),
            source: "static",
          },
          $inc: { version: 1 },
        },
        {
          session,
          runValidators: true,
        }
      );

      if (deviceResult.modifiedCount !== 1) {
        throw new Error("Device record changed");
      }
    });
  } finally {
    await session.endSession();
  }
}

async function main() {
  if (
    process.argv.length > 3 ||
    !["--preview", "--validate", "--apply"].includes(mode)
  ) {
    throw new Error("Unsupported execution mode");
  }

  console.log("Advisor repair mode:", mode);

  await connectDB();

  if (!isDBConnected()) {
    throw new Error("Database connection unavailable");
  }

  console.log("Database:", mongoose.connection.name);

  if (mongoose.connection.name !== "queenb") {
    throw new Error("Unexpected database name");
  }

  const records = await AdvisorTip.find({
    type: { $in: TARGET_TYPES },
  }).maxTimeMS(5000).lean();

  const documents = new Map(
    records.map(document => [
      document.type,
      document,
    ])
  );

  assertExpectedState(documents);

  const candidates = buildRepairCandidates(
    documents.get("other")
  );

  for (const item of candidates) {
    for (const language of LANGUAGES) {
      assertContent(item.translations[language]);
    }
  }

  console.log("\nProposed changes:");
  console.log(JSON.stringify(candidates, null, 2));

  console.log("\nPlanned database operations:");
  console.log("landmark: insert three translations");
  console.log("other: add Arabic only");
  console.log("device: replace three translations");

  if (mode === "--preview") {
    console.log("\nPreview completed.");
    console.log("No AI requests or record changes.");
    return;
  }

  if (
    process.env.ADVISOR_AI_PROVIDER !== "openai" ||
    !process.env.OPENAI_API_KEY?.trim() ||
    !(
      process.env.ADVISOR_OPENAI_MODEL?.trim() ||
      process.env.OPENAI_MODEL?.trim()
    )
  ) {
    throw new Error("OpenAI is not configured");
  }

  console.log("\nValidating recommendations...");

  const validation = await validateAdviceBatch(
    candidates
  );

  assertValidation(validation, candidates);

  console.log("All 9 validation results passed.");

  if (mode === "--validate") {
    console.log("No database records were changed.");
    return;
  }

  await backupRecords(records);

  await applyRepair(documents, candidates);

  console.log("\nRepair completed successfully.");
  console.log("Three targeted records updated.");
}

try {
  await main();
} catch (error) {
  console.error(
    "Advisor repair failed:",
    error?.name || "Error"
  );

  // Only print known internal errors, not driver errors.
  if (error?.constructor === Error) {
    console.error(error.message);
  }

  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
