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
  const rawX = Math.round(rect?.x ?? 0);
  const rawY = Math.round(rect?.y ?? 0);
  const x = Math.max(0, Math.min(width, rawX));
  const y = Math.max(0, Math.min(height, rawY));
  const right = Math.max(x, Math.min(width, Math.round(rawX + (rect?.width ?? 0))));
  const bottom = Math.max(y, Math.min(height, Math.round(rawY + (rect?.height ?? 0))));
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

function copyWithSeparableBoxBlur(data, width, height, rect, size) {
  const radius = Math.floor(size / 2);
  const workLeft = Math.max(0, rect.x);
  const workTop = Math.max(0, rect.y);
  const workRight = Math.min(width, rect.x + rect.width);
  const workBottom = Math.min(height, rect.y + rect.height);
  const workWidth = workRight - workLeft;
  const workHeight = workBottom - workTop;
  if (!workWidth || !workHeight) return new Uint8ClampedArray(data);

  let work = new Uint8ClampedArray(workWidth * workHeight * 4);
  for (let y = 0; y < workHeight; y++) {
    const sourceRow = (workTop + y) * width + workLeft;
    work.set(data.subarray(sourceRow * 4, (sourceRow + workWidth) * 4), y * workWidth * 4);
  }

  for (let pass = 0; pass < BLUR_PASSES; pass++) {
    const horizontal = new Uint8ClampedArray(work.length);
    for (let y = 0; y < workHeight; y++) {
      for (let channel = 0; channel < 3; channel++) {
        let sum = 0;
        let left = 0;
        let right = -1;
        for (let x = 0; x < workWidth; x++) {
          const nextLeft = Math.max(0, x - radius);
          const nextRight = Math.min(workWidth - 1, x + radius);
          while (right < nextRight) {
            right++;
            sum += work[(y * workWidth + right) * 4 + channel];
          }
          while (left < nextLeft) {
            sum -= work[(y * workWidth + left) * 4 + channel];
            left++;
          }
          horizontal[(y * workWidth + x) * 4 + channel] = sum / (right - left + 1);
        }
      }
      for (let x = 0; x < workWidth; x++) {
        horizontal[(y * workWidth + x) * 4 + 3] = work[(y * workWidth + x) * 4 + 3];
      }
    }

    const vertical = new Uint8ClampedArray(work.length);
    for (let x = 0; x < workWidth; x++) {
      for (let channel = 0; channel < 3; channel++) {
        let sum = 0;
        let left = 0;
        let right = -1;
        for (let y = 0; y < workHeight; y++) {
          const nextLeft = Math.max(0, y - radius);
          const nextRight = Math.min(workHeight - 1, y + radius);
          while (right < nextRight) {
            right++;
            sum += horizontal[(right * workWidth + x) * 4 + channel];
          }
          while (left < nextLeft) {
            sum -= horizontal[(left * workWidth + x) * 4 + channel];
            left++;
          }
          vertical[(y * workWidth + x) * 4 + channel] = sum / (right - left + 1);
        }
      }
      for (let y = 0; y < workHeight; y++) {
        vertical[(y * workWidth + x) * 4 + 3] = horizontal[(y * workWidth + x) * 4 + 3];
      }
    }
    work = vertical;
  }

  const output = new Uint8ClampedArray(data);
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    if (y < 0 || y >= height) continue;
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      if (x < 0 || x >= width) continue;
      const workIndex = ((y - workTop) * workWidth + x - workLeft) * 4;
      const outputIndex = (y * width + x) * 4;
      output[outputIndex] = work[workIndex];
      output[outputIndex + 1] = work[workIndex + 1];
      output[outputIndex + 2] = work[workIndex + 2];
      output[outputIndex + 3] = work[workIndex + 3];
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
  const margin = Math.ceil(size / 2) * BLUR_PASSES;
  const workRect = {
    x: region.x - margin,
    y: region.y - margin,
    width: region.width + margin * 2,
    height: region.height + margin * 2,
  };
  const clampedWorkRect = clampRect(workRect, width, height);
  const workData = copyWithSeparableBoxBlur(data, width, height, clampedWorkRect, size);
  const output = new Uint8ClampedArray(data);

  for (let y = region.y; y < region.y + region.height; y++) {
    for (let x = region.x; x < region.x + region.width; x++) {
      const index = (y * width + x) * 4;
      output[index] = workData[index];
      output[index + 1] = workData[index + 1];
      output[index + 2] = workData[index + 2];
    }
  }
  return output;
}

export function drawWithBlur(canvas, image, areas, fullResolution = false) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (fullResolution) {
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
  } else {
    const rect = canvas.getBoundingClientRect();
    const displayWidth = Math.max(1, Math.round(rect.width));
    canvas.width = displayWidth;
    canvas.height = Math.max(1, Math.round(displayWidth * image.naturalHeight / image.naturalWidth));
  }
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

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

export function createExportBlob(image, areas) {
  const canvas = document.createElement("canvas");
  drawWithBlur(canvas, image, areas, true);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Could not create image export"));
        return;
      }
      resolve(blob);
    }, "image/jpeg", 0.92);
  });
}

export function downloadBlob(blob, fileName = "queenb-safe-photo.jpg") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  try {
    a.click();
  } finally {
    URL.revokeObjectURL(a.href);
  }
}

export async function downloadCanvas(image, areas, fileName = "queenb-safe-photo.jpg") {
  downloadBlob(await createExportBlob(image, areas), fileName);
}