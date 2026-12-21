// Test process only. Never load index.js, dotenv, real provider or DB drivers.
import { mock } from "node:test";
import { once } from "node:events";
import express from "express";
import sharp from "sharp";

export const secret = "fictional-provider-detail-23";
export const box = { x: .1, y: .2, width: .3, height: .1 };
export const passport = { type: "passport", description: secret, confidence: .9, box };
export const completed = objects => ({ status: "completed", output_text: JSON.stringify({ objects }) });
export const blank = await sharp({ create: { width: 320, height: 160, channels: 3, background: "white" } }).png().toBuffer();

export async function setup({ realLocal = false, port = 0, detectors = {}, provider = "tesseract" } = {}) {
  Object.assign(process.env, {
    AI_PROVIDER: provider, VISION_ENABLED: "true", OPENAI_API_KEY: "mock-key-only",
    OPENAI_MODEL: "mock-model", OPENAI_BASE_URL: "http://127.0.0.1:1/v1", MONGO_URI: "",
  });
  const state = {
    calls: 0, writes: [], ocr: [], codes: [], people: [], metadata: {},
    coverage: { face: "ok", person: "ok" }, reply: async () => completed([]),
  };
  class FakeClient {
    responses = { create: async request => {
      state.calls++;
      return state.reply(request);
    } };
  }
  mock.module("openai", { exports: { default: FakeClient } });
  const stub = (path, exports) => mock.module(new URL("../../src/" + path + ".js", import.meta.url), { exports });
  stub("config/db", { isDBConnected: () => !realLocal });
  stub("models/Scan", { default: { create: async summary => {
    state.writes.push(summary);
    return { _id: "mock-id" };
  } } });
  if (!realLocal) {
    stub("services/metadataService", { readMetadata: async () => ({ ...state.metadata }) });
    stub("services/ocrService", { ocrAnalyze: detectors.ocr ?? (async () => state.ocr) });
    stub("services/barcodeService", { barcodeAnalyze: detectors.codes ?? (async () => state.codes) });
  }
  stub("services/peopleService", { detectPeople: async () => ({
    findings: state.people, coverage: { ...state.coverage },
  }) });
  const app = express();
  app.use(express.json());
  const { isVisionEnabled } = await import("../../src/services/visionService.js");
  app.get("/api/health", (_, res) => res.json({ status: "ok", visionAvailable: isVisionEnabled() }));
  app.use("/api/scans", (await import("../../src/routes/scanRoutes.js")).default);
  const { errorHandler, notFound } = await import("../../src/middleware/errorHandler.js");
  // Same order as index.js.
  app.use("/api", notFound);
  app.use(errorHandler);
  const server = app.listen(port, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  return { state, app, server, origin, close: () => server.close() };
}
