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
};
const BLUR_PASSES = 3;
const VALID_LEVELS = Object.values(BLUR_LEVELS);

function clampRect(rect, width, height) {
  const x = Math.max(0, Math.min(width, Math.round(rect?.x ?? 0)));
  const y = Math.max(0, Math.min(height, Math.round(rect?.y ?? 0)));
  const right = Math.max(x, Math.min(width, Math.round(x + (rect?.width ?? 0))));
  const bottom = Math.max(y, Math.min(height, Math.round(y + (rect?.height ?? 0))));
  return { x, y, width: right - x, height: bottom - y };
}

function oddKernel(size, minimum = 3) {
  let kernel = Math.max(minimum, Math.round(size));
  if (kernel % 2 === 0) kernel--;
  return Math.max(minimum, kernel);
}

function averageRegion(data, width, height, rect) {
  const left = rect.x;
  const right = rect.x + rect.width;
  const top = rect.y;
  const bottom = rect.y + rect.height;
  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;

  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const index = (y * width + x) * 4;
      red += data[index];
      green += data[index + 1];
      blue += data[index + 2];
      count++;
    }
  }

  if (!count) return { r: 0, g: 0, b: 0 };
  return { r: red / count, g: green / count, b: blue / count };
}

function copyWithBoxBlur(data, width, height, rect, size) {
  const output = new Uint8ClampedArray(data);
  const left = rect.x;
  const right = rect.x + rect.width;
  const top = rect.y;
  const bottom = rect.y + rect.height;
  const radius = Math.floor(size / 2);
  const stride = width + 1;
  const prefix = new Uint32Array(stride * (height + 1) * 3);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sourceIndex = (y * width + x) * 4;
      const prefixIndex = ((y + 1) * stride + x + 1) * 3;
      const leftIndex = (prefixIndex - 3);
      const topIndex = (prefixIndex - stride * 3);
      const diagonalIndex = (topIndex - 3);

      prefix[prefixIndex] = prefix[leftIndex] + prefix[topIndex] - prefix[diagonalIndex] + data[sourceIndex];
      prefix[prefixIndex + 1] = prefix[leftIndex + 1] + prefix[topIndex + 1] - prefix[diagonalIndex + 1] + data[sourceIndex + 1];
      prefix[prefixIndex + 2] = prefix[leftIndex + 2] + prefix[topIndex + 2] - prefix[diagonalIndex + 2] + data[sourceIndex + 2];
    }
  }

  function getPrefix(x, y, channel) {
    if (x < 0 || y < 0) return 0;
    return prefix[((y + 1) * stride + x + 1) * 3 + channel];
  }

  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const kernelLeft = Math.max(0, x - radius);
      const kernelRight = Math.min(width - 1, x + radius);
      const kernelTop = Math.max(0, y - radius);
      const kernelBottom = Math.min(height - 1, y + radius);
      const count = (kernelRight - kernelLeft + 1) * (kernelBottom - kernelTop + 1);
      const index = (y * width + x) * 4;

      for (let channel = 0; channel < 3; channel++) {
        const sum =
          getPrefix(kernelRight, kernelBottom, channel) -
          getPrefix(kernelLeft - 1, kernelBottom, channel) -
          getPrefix(kernelRight, kernelTop - 1, channel) +
          getPrefix(kernelLeft - 1, kernelTop - 1, channel);
        output[index + channel] = sum / count;
      }
    }
  }

  return output;
}

export function blurRegion(data, width, height, rect, level) {
  if (!(data instanceof Uint8ClampedArray)) {
    throw new TypeError("data must be a Uint8ClampedArray");
  }

  const region = clampRect(rect, width, height);
  if (region.width === 0 || region.height === 0) {
    return new Uint8ClampedArray(data);
  }

  if (level === BLUR_LEVELS.SOLID) {
    const output = new Uint8ClampedArray(data);
    const average = averageRegion(data, width, height, region);
    for (let y = region.y; y < region.y + region.height; y++) {
      for (let x = region.x; x < region.x + region.width; x++) {
        const index = (y * width + x) * 4;
        output[index] = average.r;
        output[index + 1] = average.g;
        output[index + 2] = average.b;
      }
    }
    return output;
  }

  const size = level === BLUR_LEVELS.STRONG
    ? oddKernel(Math.min(region.width, region.height) / 4)
    : BLUR_SIZES[BLUR_LEVELS.LIGHT];
  let output = new Uint8ClampedArray(data);

  for (let pass = 0; pass < BLUR_PASSES; pass++) {
    output = copyWithBoxBlur(output, width, height, region, size);
  }

  return output;
}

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
    source.data.set(blurRegion(source.data, source.width, source.height, area.box, area.level));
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