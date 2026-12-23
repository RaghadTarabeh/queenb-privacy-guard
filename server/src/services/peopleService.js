import sharp from "sharp";
import { iou } from "./geometry.js";
import { models, verifiedBytes } from "./modelFiles.js";
import { side, decode, decodeScreens } from "./peopleGeometry.js";

export async function preparePeopleImage(buffer, contentSide = side) {
  return sharp(buffer).rotate().resize(contentSide, contentSide, { fit: "inside" })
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

// Different scales can describe the same body. Keep the original region on
// a strong match. Don't suppress a neighbour just because the boxes touch.
export function combinePeople(primary, extra) {
  const result = [...primary];
  for (const f of extra) {
    if (!result.some(p => iou(p.box, f.box) > 0.6)) result.push(f);
  }
  return result;
}

async function infer(session, type, image, margin, top, onOutput) {
  const output = await session(image);
  try {
    onOutput?.(output);
    return decode(type, output, image.info, margin, margin ? top : 0);
  } finally {
    for (const tensor of Object.values(output)) tensor.dispose?.();
  }
}

export function createPeopleDetector(load = initialize, prepare = preparePeopleImage, timeoutMs = 15000) {
  const sessions = new Map();
  let active = false;
  async function run(buffer, { padding = 0.08, forehead = 0.10, multiScale = true, timings } = {}) {
    const findings = [], coverage = {};
    let screens = [];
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
          const margin = Number.isFinite(padding) ? Math.min(0.25, Math.max(0, padding)) : 0.08;
          const top = Number.isFinite(forehead) ? Math.min(0.25, Math.max(0, forehead)) : 0.10;
          const session = sessions.get(type);
          // The person model also knows screens. Reading them costs no second run.
          const primary = await infer(session, type, image, margin, top,
            type === "person" ? output => { screens = decodeScreens(output, image.info); } : undefined);
          findings.push(...primary);
          const faces = findings.filter(f => f.type === "face").length;
          // A second scale is a proposal source only. Never infer a body from a face.
          if (multiScale && type === "person" && faces >= 2 && primary.length < faces) {
            const smaller = await prepare(buffer, 256);
            const extra = await infer(session, type, smaller, margin, top);
            findings.push(...combinePeople(primary, extra).slice(primary.length));
          }
          coverage[type] = "ok";
          if (timings) timings[type] = { initMs: ready-start, runMs: performance.now()-ready };
        } catch (err) {
          coverage[type] = err?.code === "ENOENT" ? "missing" : "failed";
        }
      }
      return screens.length ? { findings, coverage, screens } : { findings, coverage };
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
