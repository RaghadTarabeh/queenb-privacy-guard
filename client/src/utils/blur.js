// Draws the photo on a canvas, and (TODO) hides the sensitive areas.
// Boxes are relative (0..1): { x, y, width, height }, the same shape the server returns.
// Re-drawing on a canvas also REMOVES all metadata (GPS etc.) from the downloaded copy.

export function drawWithBlur(canvas, image, boxes) {
  const ctx = canvas.getContext("2d");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  ctx.drawImage(image, 0, 0);

  boxes.forEach((box) => {
    // Convert the relative box (0..1) to pixels on this canvas
    const x = Math.round(box.x * canvas.width);
    const y = Math.round(box.y * canvas.height);
    const w = Math.max(1, Math.round(box.width * canvas.width));
    const h = Math.max(1, Math.round(box.height * canvas.height));

    hideArea(ctx, x, y, w, h);
  });
}

// TODO (blur feature): hide the area at (x, y) with size w × h.
// Ideas:
//   - pixelate: read the pixels with ctx.getImageData and paint big squares
//   - blur: ctx.filter = "blur(12px)" and draw the image again only inside the area
//   - black box: ctx.fillRect
//   - let the user choose the style (and save it in the user's preferences)
// Make sure the text can NOT be read after hiding, even on big text like license plates.
function hideArea(ctx, x, y, w, h) {
  // not implemented yet: the photo stays clear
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
