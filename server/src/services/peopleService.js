import sharp from "sharp";
import { models, verifiedBytes } from "./modelFiles.js";
import { side, decode } from "./peopleGeometry.js";

export async function preparePeopleImage(buffer) {
  return sharp(buffer).rotate().resize(side, side, { fit: "inside" })
    .removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
}

export function pixels({data, info}, type) {
  const plane = side*side, values = new Float32Array(3*plane);
  if (type === "person") values.fill(114);
  // YuNet uses BGR, the Zoo YOLOX demo uses RGB. Both use byte-scale values.
  const red = type === "face" ? 2*plane : 0;
  for (let y=0; y<info.height; y++) {
    for (let x=0; x<info.width; x++) {
      const src = (y*info.width+x)*3, dst = y*side+x;
      values[red+dst] = data[src];
      values[plane+dst] = data[src+1];
      values[2*plane-red+dst] = data[src+2];
    }
  }
  return values;
}

async function initialize(type) {
  const bytes = await verifiedBytes(models[type]);
  // ORT 1.31.1 checks this process flag once during native 1DS initialization.
  process.env.ORT_DISABLE_TELEMETRY = "1";
  const ort = await import("onnxruntime-node");
  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: ["cpu"], intraOpNumThreads: 2, interOpNumThreads: 1,
    executionMode: "sequential", enableCpuMemArena: false,
  });
  const names = session.outputNames.filter(name => !name.startsWith("kps_"));
  return async image => {
    const input = new ort.Tensor("float32", pixels(image,type), [1,3,side,side]);
    try {
      return await session.run({ [session.inputNames[0]]: input }, names);
    } finally {
      input.dispose();
    }
  };
}

export function createPeopleDetector(load = initialize, prepare = preparePeopleImage, timeoutMs = 15000) {
  const sessions = new Map();
  let active = false;
  async function run(buffer, { padding = 0.08, forehead = 0.10, timings } = {}) {
    const findings = [], coverage = {};
    // Never queue uploaded buffers. Overload is explicitly reported to the caller.
    if (active) return { findings, coverage: { face: "busy", person: "busy" } };
    active = true;
    try {
      let image;
      try { image = await prepare(buffer); }
      catch { return { findings, coverage: { face: "invalid_image", person: "invalid_image" } }; }
      for (const type of Object.keys(models)) {
        try {
          const start = performance.now();
          if (!sessions.has(type)) sessions.set(type, await load(type));
          const ready = performance.now();
          const output = await sessions.get(type)(image);
          try {
            const margin = Number.isFinite(padding) ? Math.min(0.25, Math.max(0, padding)) : 0.08;
            const top = Number.isFinite(forehead) ? Math.min(0.25, Math.max(0, forehead)) : 0.10;
            findings.push(...decode(type, output, image.info, margin, margin ? top : 0));
            coverage[type] = "ok";
            if (timings) timings[type] = { initMs: ready-start, runMs: performance.now()-ready };
          } finally {
            for (const tensor of Object.values(output)) tensor.dispose?.();
          }
        } catch (err) {
          coverage[type] = err?.code === "ENOENT" ? "missing" : "failed";
        }
      }
      return { findings, coverage };
    } finally {
      active = false;
    }
  }
  return async function detect(buffer, options) {
    // A JS deadline cannot cancel native kernels. Keep the slot reserved until
    // run() actually settles, so repeated deadlines cannot queue more images.
    let timer;
    const deadline = new Promise(resolve => {
      timer = setTimeout(() => resolve({ findings: [], coverage: {face:"timeout", person:"timeout"} }),timeoutMs);
    });
    try { return await Promise.race([run(buffer,options),deadline]); }
    finally { clearTimeout(timer); }
  };
}

export const detectPeople = createPeopleDetector();
