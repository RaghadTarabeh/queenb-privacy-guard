// Every error in the server ends up here and is returned to the client in the same shape:
// { error: "message" }
export function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  if (err.code === "LIMIT_FILE_SIZE") status = 413;

  console.error(`[${status}]`, err.message);
  res.status(status).json({
    error: status === 500 ? "Something went wrong on the server" : err.message,
  });
}
