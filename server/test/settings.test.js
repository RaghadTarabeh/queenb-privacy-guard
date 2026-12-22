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

test("settings reads and writes are scoped to the client ID", async t => {
  setConnected(t, true);
  const savedSettings = new Map();
  const findOne = t.mock.method(Settings, "findOne", filter => ({
    lean: async () => savedSettings.get(filter.clientId) ?? null,
  }));
  const findOneAndUpdate = t.mock.method(Settings, "findOneAndUpdate", (filter, update) => {
    const saved = { ...update.$set };
    savedSettings.set(filter.clientId, saved);
    return { lean: async () => saved };
  });

  const putRes = response();
  await putSettings({
    get: () => "client-A",
    body: { defaultLevel: "strong", skipTypes: ["phone"] },
  }, putRes);

  const getARes = response();
  await getSettings({ get: () => "client-A" }, getARes);
  const getBRes = response();
  await getSettings({ get: () => "client-B" }, getBRes);

  assert.equal(putRes.statusCode, 200);
  assert.deepEqual(getARes.body, {
    defaultLevel: "strong",
    skipTypes: ["phone"],
  });
  assert.deepEqual(getBRes.body, DEFAULT_SETTINGS);
  assert.deepEqual(findOneAndUpdate.mock.calls[0].arguments[0], {
    clientId: "client-A",
  });
  assert.deepEqual(findOne.mock.calls.map(call => call.arguments[0]), [
    { clientId: "client-A" },
    { clientId: "client-B" },
  ]);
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
