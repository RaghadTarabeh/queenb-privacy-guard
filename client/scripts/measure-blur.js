import { performance } from "node:perf_hooks";
import { blurRegion } from "../src/utils/blur.js";

const width = 4000;
const height = 3000;
const rounds = Number(process.argv[2] ?? 3);
if (!Number.isInteger(rounds) || rounds < 1) throw new Error("Expected a positive run count");

const data = new Uint8ClampedArray(width * height * 4);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const index = (y * width + x) * 4;
    data[index] = (x * 17 + y * 11) & 255;
    data[index + 1] = (x * 7 + y * 19) & 255;
    data[index + 2] = (x * 13 + y * 5) & 255;
    data[index + 3] = 255;
  }
}

const areas = [
  { x: 250, y: 300, width: 900, height: 650, level: "light" },
  { x: 1450, y: 900, width: 1100, height: 850, level: "strong" },
  { x: 2850, y: 1800, width: 800, height: 700, level: "solid" },
];

function measure() {
  let result = data;
  const start = performance.now();
  for (const area of areas) {
    result = blurRegion(result, width, height, area, area.level);
  }
  return { elapsedMs: performance.now() - start, result };
}

measure();
const samples = [];
for (let round = 0; round < rounds; round++) {
  const { elapsedMs, result } = measure();
  samples.push(elapsedMs);
  if (result.length !== data.length) throw new Error("Unexpected output size");
}

samples.sort((a, b) => a - b);
const middle = Math.floor(samples.length / 2);
const median = samples.length % 2
  ? samples[middle]
  : (samples[middle - 1] + samples[middle]) / 2;

console.log(JSON.stringify({
  image: `${width}x${height}`,
  areas: areas.length,
  rounds,
  medianMs: Number(median.toFixed(2)),
  samplesMs: samples.map((value) => Number(value.toFixed(2))),
  rssMiB: Number((process.memoryUsage().rss / 1024 / 1024).toFixed(2)),
}));
