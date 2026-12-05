// Draws the image on a canvas and pixelates the chosen areas.
// Boxes are relative (0..1), the same shape the server returns.
// Re-drawing on a canvas also REMOVES all metadata (GPS etc.) from the downloaded copy.

export function drawWithBlur(canvas, image, boxes) {
  const ctx = canvas.getContext("2d");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  ctx.drawImage(image, 0, 0);

  boxes.forEach((box) => {
    const x = Math.round(box.x * canvas.width);
    const y = Math.round(box.y * canvas.height);
    const w = Math.max(1, Math.round(box.width * canvas.width));
    const h = Math.max(1, Math.round(box.height * canvas.height));
    pixelate(ctx, x, y, w, h);
  });
}

function pixelate(ctx, x, y, w, h) {
  const block = Math.max(8, Math.round(Math.min(w, h) / 6));
  const { data } = ctx.getImageData(x, y, w, h);
  for (let by = 0; by < h; by += block) {
    for (let bx = 0; bx < w; bx += block) {
      const i = (by * w + bx) * 4;
      ctx.fillStyle = `rgb(${data[i]}, ${data[i + 1]}, ${data[i + 2]})`;
      ctx.fillRect(x + bx, y + by, Math.min(block, w - bx), Math.min(block, h - by));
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
