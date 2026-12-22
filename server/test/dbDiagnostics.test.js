import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connectDB, classifyDbError, isDBConnected, DB_DIAGNOSTICS } from "../src/config/db.js";

// Synthetic values only. No dotenv, no Atlas, no real host.
const SECRET = "sentinel-db-pass-41c9";
const URI = `mongodb+srv://user:${SECRET}@cluster-sentinel.example.invalid/app`;
const LEAK = /sentinel|41c9|example\.invalid|mongodb|10\.1\.2\.3|whitelist|allowlist/i;

const named = (name, props = {}) => Object.assign(Error(`${name} ${SECRET} 10.1.2.3`), { name }, props);
const selection = (...serverErrors) => named("MongooseServerSelectionError", {
  reason: { servers: new Map(serverErrors.map((error, i) => [`host-${i}-${SECRET}:27017`, { error }])) },
});
const cases = [
  ["parse", named("MongoParseError"), "db_invalid_uri"],
  ["srv lookup", Object.assign(Error(`querySrv ENOTFOUND ${SECRET}`), { code: "ENOTFOUND", syscall: "querySrv" }), "db_dns"],
  ["host lookup", selection(named("MongoNetworkError", { cause: { code: "EAI_AGAIN", syscall: "getaddrinfo" } })), "db_dns"],
  ["auth", named("MongoServerError", { code: 18, codeName: "AuthenticationFailed" }), "db_auth"],
  ["atlas auth", named("MongoServerError", { code: 8000 }), "db_auth"],
  ["tls", selection(named("MongoNetworkError", { cause: { code: "ERR_SSL_WRONG_VERSION_NUMBER" } })), "db_tls"],
  ["certificate", selection(named("MongoNetworkError", { cause: { code: "CERT_HAS_EXPIRED" } })), "db_tls"],
  ["all timed out", selection(named("MongoNetworkTimeoutError"), named("MongoNetworkTimeoutError")), "db_timeout"],
  ["refused", selection(named("MongoNetworkError", { cause: { code: "ECONNREFUSED" } })), "db_server_selection"],
  ["no server detail", selection(), "db_server_selection"],
  ["other server error", named("MongoServerError", { code: 13 }), "db_unknown"],
  ["plain error", Error(SECRET), "db_unknown"],
];

test("driver failures map to fixed codes and log nothing from the driver", async t => {
  for (const [name, error, code] of cases) {
    await t.test(name, async t => {
      assert.equal(classifyDbError(error), code);
      t.mock.method(mongoose, "connect", async () => { throw error; });
      const logs = [];
      for (const level of ["log", "warn", "error"]) {
        t.mock.method(console, level, (...args) => logs.push(args.join(" ")));
      }
      process.env.MONGO_URI = URI;
      try {
        await connectDB();
      } finally {
        delete process.env.MONGO_URI;
      }
      assert.deepEqual(logs, [`Database unavailable (${code}). Scans can continue without storage.`]);
      assert.doesNotMatch(logs.join(" "), LEAK);
      assert.equal(isDBConnected(), false);
    });
  }
});

test("a real driver parse error and odd values stay safe", async () => {
  const parse = await new mongoose.Mongoose().connect(`not-a-uri-${SECRET}`).then(() => null, e => e);
  assert.equal(classifyDbError(parse), "db_invalid_uri");
  for (const odd of [undefined, null, "text", 42, {}]) assert.equal(classifyDbError(odd), "db_unknown");
  const loop = named("MongoNetworkError");
  loop.cause = loop;
  assert.equal(classifyDbError(loop), "db_unknown");
  assert.equal(classifyDbError(new Proxy({}, { get() { throw Error(SECRET); } })), "db_unknown");
});

test("missing configuration skips the driver and says so with a code", async t => {
  const connect = t.mock.method(mongoose, "connect", async () => {});
  const warn = t.mock.method(console, "warn", () => {});
  delete process.env.MONGO_URI;
  await connectDB();
  assert.equal(connect.mock.callCount(), 0);
  assert.match(warn.mock.calls[0].arguments.join(" "), /\[db_not_configured\]$/);
});

test("codes are fixed words", () => {
  for (const code of DB_DIAGNOSTICS) assert.match(code, /^db_[a-z_]+$/);
  for (const [, , code] of cases) assert.ok(DB_DIAGNOSTICS.includes(code));
});
