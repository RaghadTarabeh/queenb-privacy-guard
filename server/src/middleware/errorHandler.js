// Every error in the server ends up here and is returned to the client in the same shape:
// { error: "message" }
import multer from "multer";

export function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  if (err instanceof multer.MulterError) status = 400;
  if (err.code === "LIMIT_FILE_SIZE") status = 413;

  console.error(`Request failed [${status}]`);
  const messages = {
    400: "Invalid request",
    413: "File too large",
    503: "Scanner busy. Please retry.",
    504: "Detector timed out",
  };
  const invalidType = status === 400 && err.message === "Only image files are allowed";
  res.status(status).json({
    error: invalidType ? err.message : messages[status] ?? "Something went wrong on the server",
  });
}

// Unknown API paths answer in the same JSON shape instead of an HTML page.
export function notFound(req, res) {
  res.status(404).json({ error: "Not found" });
}
