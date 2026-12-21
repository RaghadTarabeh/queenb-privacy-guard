import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Settings from "../src/models/Settings.js";
import {
  DEFAULT_SETTINGS,
  getSettings,
  putSettings,
} from "../src/controllers/settingsController.js";

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function setConnected(t, connected) {
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    value: connected ? 1 : 0,
  });
  t.after(() => {
    Object.defineProperty(mongoose.connection, "readyState", {
      configurable: true,
      value: 0,
    });
  });
}

test("valid save upserts settings for the anonymous client", async t => {
  setConnected(t, true);
  t.mock.method(Settings, "findOneAndUpdate", () => ({
    lean: async () => ({
      defaultLevel: "light",
      skipTypes: ["phone", "face"],
    }),
  }));

  const req = {
    get: () => "client-123",
    body: { defaultLevel: "light", skipTypes: ["phone", "face"] },
  };
  const res = response();
  await putSettings(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    defaultLevel: "light",
    skipTypes: ["phone", "face"],
  });
});

test("invalid body returns 400", async t => {
  setConnected(t, true);
  const req = {
    get: () => "client-123",
    body: { defaultLevel: "extreme", skipTypes: ["phone"] },
  };
  const res = response();
  await putSettings(req, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error, "Invalid settings");
});

test("missing header returns 400", async t => {
  setConnected(t, true);
  const req = { get: () => undefined, body: {} };
  const res = response();
  await putSettings(req, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error, "Missing or malformed X-Anonymous-Client-ID");
});

test("no saved settings returns defaults", async t => {
  setConnected(t, true);
  t.mock.method(Settings, "findOne", () => ({
    lean: async () => null,
  }));
  const req = { get: () => "client-123" };
  const res = response();
  await getSettings(req, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, DEFAULT_SETTINGS);
});

test("no MongoDB returns 503", async t => {
  setConnected(t, false);
  const req = { get: () => "client-123", body: { defaultLevel: "solid", skipTypes: [] } };

  const getRes = response();
  await getSettings(req, getRes);
  assert.equal(getRes.statusCode, 503);
  assert.equal(getRes.body.error, "Settings storage unavailable");

  const putRes = response();
  await putSettings(req, putRes);
  assert.equal(putRes.statusCode, 503);
  assert.equal(putRes.body.error, "Settings storage unavailable");
});
