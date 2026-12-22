// Scan history: privacy rules, filters and statistics. No MongoDB connection.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import mongoose from "mongoose";
import Scan from "../src/models/Scan.js";

let connected = true;
mock.module(new URL("../src/config/db.js", import.meta.url), { exports: { isDBConnected: () => connected } });
const { default: historyRoutes } = await import("../src/routes/historyRoutes.js");
const { readHistoryOwner } = await import("../src/middleware/clientId.js");
const { saveSummary } = await import("../src/services/scanStorage.js");
const { buildHistoryFilter, buildInsight, chooseInsight, emptyStats } = await import("../src/services/historyService.js");

const ID = "3f2b8c1e-9a4d-4e1b-8c2f-0a1b2c3d4e5f";
const headers = { "X-Anonymous-Client-ID": ID };

async function call(t, path = "", options = {}) {
  const app = express().use("/api/history", historyRoutes);
  const server = app.listen(0);
  t.after(() => server.close());
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/history${path}`, { headers, ...options });
  return { status: res.status, body: await res.json() };
}

test("history requests without a valid ID are rejected", async t => {
  for (const bad of [{}, { "X-Anonymous-Client-ID": "short" }, { "X-Anonymous-Client-ID": "$ne:null-------" }]) {
    assert.equal((await call(t, "", { headers: bad })).status, 400);
  }
});

test("a scan gets an owner only when history is on", () => {
  const owner = values => {
    const req = { get: name => values[name] };
    readHistoryOwner(req, {}, () => {});
    return req.historyClientId;
  };
  assert.equal(owner(headers), undefined);
  assert.equal(owner({ ...headers, "X-Save-History": "false" }), undefined);
  assert.equal(owner({ ...headers, "X-Save-History": "true" }), ID);
  assert.equal(owner({ "X-Save-History": "true" }), null);
});

test("saveSummary stores the ID only when there is one", async () => {
  const create = mock.fn(async () => ({ _id: "x" }));
  const report = { riskLevel: "high", findings: [{ type: "phone", text: "private" }] };
  await saveSummary(report, { create }, () => true, 100, ID);
  await saveSummary(report, { create }, () => true, 100, null);
  assert.deepEqual(create.mock.calls.map(c => c.arguments[0]), [
    { riskLevel: "high", findingTypes: ["phone"], clientId: ID },
    { riskLevel: "high", findingTypes: ["phone"] },
  ]);
});

test("filters stay inside her own history and ignore unsafe values", () => {
  assert.deepEqual(buildHistoryFilter(ID, { riskLevel: "high,bad", type: "phone" }),
    { clientId: ID, riskLevel: { $in: ["high"] }, findingTypes: "phone" });
  assert.deepEqual(buildHistoryFilter(ID, { riskLevel: { $ne: null }, type: "$where", clientId: "other", from: "x" }),
    { clientId: ID });
});

test("deleting is limited to her own scans", async t => {
  const one = t.mock.method(Scan, "deleteOne", async () => ({ deletedCount: 0 }));
  const all = t.mock.method(Scan, "deleteMany", async () => ({ deletedCount: 2 }));
  const id = String(new mongoose.Types.ObjectId());
  assert.equal((await call(t, "/" + id, { method: "DELETE" })).status, 404);
  assert.deepEqual(one.mock.calls[0].arguments, [{ _id: id, clientId: ID }]);
  assert.equal((await call(t, "/not-an-id", { method: "DELETE" })).status, 404);
  assert.deepEqual((await call(t, "", { method: "DELETE" })).body, { deleted: 2 });
  assert.deepEqual(all.mock.calls[0].arguments, [{ clientId: ID }]);
});

test("offline and failing databases give safe answers", async t => {
  connected = false;
  t.after(() => { connected = true; });
  assert.equal((await call(t)).body.dbConnected, false);
  assert.equal((await call(t, "/stats")).body.dbConnected, false);
  assert.equal((await call(t, "", { method: "DELETE" })).status, 503);
  connected = true;
  t.mock.method(Scan, "aggregate", async () => { throw Error("private driver details"); });
  const failed = await call(t, "/stats");
  assert.equal(failed.status, 503);
  assert.ok(!JSON.stringify(failed.body).includes("private"));
});

test("praise needs at least one scan this week", () => {
  const stats = { total: 2, byType: [], lastWeek: { total: 2, risky: 2 } };
  assert.doesNotMatch(buildInsight({ ...stats, thisWeek: { total: 0, risky: 0 } }), /Great job/);
  assert.match(buildInsight({ ...stats, thisWeek: { total: 1, risky: 0 } }), /Great job/);
});

test("one girl can never list or count another girl's scans", async t => {
  const OTHER = "00000000-1111-4222-8333-444444444444";
  const rows = [ID, OTHER].map(clientId => ({
    _id: new mongoose.Types.ObjectId(), clientId, riskLevel: "high", findingTypes: ["phone"], createdAt: new Date(),
  }));
  t.mock.method(Scan, "find", filter => {
    const found = rows.filter(r => r.clientId === filter.clientId);
    const query = { sort: () => query, skip: () => query, limit: () => query, select: () => query, lean: async () => found };
    return query;
  });
  t.mock.method(Scan, "countDocuments", async filter => rows.filter(r => r.clientId === filter.clientId).length);
  const aggregate = t.mock.method(Scan, "aggregate", async () => [{ byRisk: [], byType: [], thisWeek: [], lastWeek: [] }]);

  // Another ID in the query string must be ignored.
  const { body } = await call(t, `?clientId=${OTHER}`);
  assert.equal(body.total, 1);
  assert.deepEqual(body.scans.map(s => s._id), [String(rows[0]._id)]);
  assert.ok(!JSON.stringify(body).includes("clientId"));

  await call(t, `/stats?clientId=${OTHER}`);
  assert.deepEqual(aggregate.mock.calls[0].arguments[0][0], { $match: { clientId: ID } });
});

test("statistics include a key that the app can translate", () => {
  const quiet = { total: 0, risky: 0 };
  const stats = { total: 2, byType: [], thisWeek: quiet, lastWeek: quiet };
  assert.equal(emptyStats().insightKey, null);
  assert.equal(chooseInsight({ ...stats, total: 0 }), null);
  assert.equal(buildInsight({ ...stats, total: 0 }), null);
  assert.equal(chooseInsight({ ...stats, thisWeek: { total: 1, risky: 0 }, lastWeek: { total: 2, risky: 2 } }), "fewer_risky");
  assert.equal(chooseInsight({ ...stats, byType: [{ type: "phone", count: 1 }] }), "tip_phone");
  assert.equal(chooseInsight({ ...stats, byType: [{ type: "barcode", count: 1 }] }), "keep_going");
  assert.equal(chooseInsight({ ...stats, byType: [{ type: "constructor", count: 1 }] }), "keep_going");
  assert.match(buildInsight({ ...stats, byType: [{ type: "phone", count: 1 }] }), /Phone numbers/);
});

// ---- Browsers and proxies must never keep a copy of private history.
test("every history answer says Cache-Control: no-store", async t => {
  const app = express().use("/api/history", historyRoutes);
  const server = app.listen(0);
  t.after(() => server.close());
  t.after(() => { connected = true; });
  const base = `http://127.0.0.1:${server.address().port}/api/history`;
  const check = async (name, status, path, options = {}) => {
    const res = await fetch(base + path, { headers, ...options });
    await res.arrayBuffer();
    assert.equal(res.status, status, name);
    assert.equal(res.headers.get("cache-control"), "no-store", name);
  };
  const id = "/" + String(new mongoose.Types.ObjectId());
  const remove = { method: "DELETE" };

  const query = { sort: () => query, skip: () => query, limit: () => query, select: () => query, lean: async () => [] };
  const find = t.mock.method(Scan, "find", () => query);
  t.mock.method(Scan, "countDocuments", async () => 0);
  const aggregate = t.mock.method(Scan, "aggregate", async () => [{ byRisk: [], byType: [], thisWeek: [], lastWeek: [] }]);
  const one = t.mock.method(Scan, "deleteOne", async () => ({ deletedCount: 1 }));
  const all = t.mock.method(Scan, "deleteMany", async () => ({ deletedCount: 2 }));

  await check("list", 200, "");
  await check("stats", 200, "/stats");
  await check("delete one", 200, id, remove);
  await check("delete all", 200, "", remove);

  one.mock.mockImplementation(async () => ({ deletedCount: 0 }));
  await check("scan not found", 404, id, remove);

  for (const [path, options] of [["", {}], ["/stats", {}], [id, remove], ["", remove]]) {
    await check("no ID " + path, 400, path, { ...options, headers: {} });
    await check("bad ID " + path, 400, path, { ...options, headers: { "X-Anonymous-Client-ID": "bad" } });
  }

  const broken = () => { throw Error("database failed"); };
  for (const method of [find, aggregate, one, all]) method.mock.mockImplementation(broken);
  for (const [path, options] of [["", {}], ["/stats", {}], [id, remove], ["", remove]]) {
    await check("database error " + path, 503, path, options);
  }

  connected = false;
  await check("offline list", 200, "");
  await check("offline stats", 200, "/stats");
  await check("offline delete one", 503, id, remove);
  await check("offline delete all", 503, "", remove);
});
