import RGB from "./RGB.js";

export const BLUR_LEVELS = {
  LIGHT: "light",
  STRONG: "strong",
  SOLID: "solid",
};

export const BLUR_LEVEL_OPTIONS = [
  { id: BLUR_LEVELS.LIGHT, label: "Low" },
  { id: BLUR_LEVELS.STRONG, label: "Medium" },
  { id: BLUR_LEVELS.SOLID, label: "High" },
];

const BLUR_SIZES = {
  [BLUR_LEVELS.LIGHT]: 3,
  [BLUR_LEVELS.STRONG]: 15,
  [BLUR_LEVELS.SOLID]: 25,
};
const BLUR_PASSES = 3;
const VALID_LEVELS = Object.values(BLUR_LEVELS);

export function drawWithBlur(canvas, image, areas) {
  const ctx = canvas.getContext("2d");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  ctx.drawImage(image, 0, 0);

  if (!areas.length) return;

  const pixelAreas = areas.map((area) => toPixelArea(area, canvas));
  let source = ctx.getImageData(0, 0, canvas.width, canvas.height);

  for (const area of pixelAreas) {
    if (area.blurred === false) continue;
    const blurSize = BLUR_SIZES[area.level] ?? BLUR_SIZES[BLUR_LEVELS.SOLID];
    for (let pass = 0; pass < BLUR_PASSES; pass++) {
      const output = ctx.createImageData(canvas.width, canvas.height);
      output.data.set(source.data);
      blurArea(source, output, area.box, blurSize);
      source = output;
    }
  }

  ctx.putImageData(source, 0, 0);
}

function toPixelArea(area, canvas) {
  const level = VALID_LEVELS.includes(area.level) ? area.level : BLUR_LEVELS.SOLID;
  return {
    level,
    blurred: area.blurred,
    box: {
      x: Math.round(area.box.x * canvas.width),
      y: Math.round(area.box.y * canvas.height),
      width: Math.max(1, Math.round(area.box.width * canvas.width)),
      height: Math.max(1, Math.round(area.box.height * canvas.height)),
    },
  };
}

function blurArea(source, output, box, size) {
  const left = Math.max(0, box.x);
  const right = Math.min(source.width, box.x + box.width);
  const top = Math.max(0, box.y);
  const bottom = Math.min(source.height, box.y + box.height);

  for (let py = top; py < bottom; py++) {
    for (let px = left; px < right; px++) {
      const average = RGB.averageSquare(source, px, py, size);
      const index = (py * source.width + px) * 4;
      output.data[index] = average.r;
      output.data[index + 1] = average.g;
      output.data[index + 2] = average.b;
    }
  }
}

export function downloadCanvas(canvas, fileName = "queenb-safe-photo.jpg") {
  canvas.toBlob(
    (blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(a.href);
    },
    "image/jpeg",
    0.92
  );
}