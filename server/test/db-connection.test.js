import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connectDB, isDBConnected } from "../src/config/db.js";

// No dotenv or server startup. Replace the driver before calling connectDB.
test("absent configuration and connection failure leave storage optional", async t => {
  const connect = t.mock.method(mongoose, "connect", async () => {
    throw Error("synthetic driver details");
  });
  const warn = t.mock.method(console, "warn", () => {});
  const error = t.mock.method(console, "error", () => {});
  delete process.env.MONGO_URI;
  await connectDB();
  assert.equal(connect.mock.callCount(), 0);
  process.env.MONGO_URI = "mock-only";
  try {
    await connectDB();
  } finally {
    delete process.env.MONGO_URI;
  }
  assert.equal(connect.mock.callCount(), 1);
  assert.equal(isDBConnected(), false);
  assert.equal(warn.mock.callCount(), 2);
  for (const logger of [warn,error]) {
    for (const call of logger.mock.calls) {
      assert.ok(!/driver details|mock-only/.test(call.arguments.join(" ")));
    }
  }
});
