import RGB from "./RGB.js";

const BLUR_SIZES = {
  low: 3,
  medium: 9,
  high: 15,
};
const BLUR_PASSES = 3;

// Draws the photo on a canvas and covers the sensitive areas.
// Boxes are relative (0..1): { x, y, width, height }, the same shape the server returns.
// Re-drawing on a canvas also REMOVES all metadata (GPS etc.) from the downloaded copy.

export function drawWithBlur(canvas, image, boxes, level = "low") {
  const size = BLUR_SIZES[level];
  if (!Number.isInteger(size)) {
    throw new Error(`Unknown blur level: ${level}`);
  }

  const ctx = canvas.getContext("2d");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  ctx.drawImage(image, 0, 0);

  if (!boxes.length) return;

  const pixelBoxes = boxes.map((box) => {
    // Convert the relative box (0..1) to pixels on this canvas
    const x = Math.round(box.x * canvas.width);
    const y = Math.round(box.y * canvas.height);
    const w = Math.max(1, Math.round(box.width * canvas.width));
    const h = Math.max(1, Math.round(box.height * canvas.height));

    return { x, y, w, h };
  });

  let source = ctx.getImageData(0, 0, canvas.width, canvas.height);

  for (let pass = 0; pass < BLUR_PASSES; pass++) {
    const output = ctx.createImageData(canvas.width, canvas.height);
    output.data.set(source.data);

    pixelBoxes.forEach((box) => {
      blurAreaWithSoftEdge(source, output, box, size);
    });

    source = output;
  }

  ctx.putImageData(source, 0, 0);
}

function blurAreaWithSoftEdge(source, output, box, size) {
  const padding = size;
  const left = Math.max(0, box.x - padding);
  const right = Math.min(source.width, box.x + box.w + padding);
  const top = Math.max(0, box.y - padding);
  const bottom = Math.min(source.height, box.y + box.h + padding);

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
