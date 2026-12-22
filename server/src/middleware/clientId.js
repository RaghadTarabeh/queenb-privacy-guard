// Reads the anonymous ID that the extension sends in the "X-Client-Id" header.
// We have no login, so this ID is how we know which history belongs to whom.
//
// readClientId   -> sets req.clientId if the header is valid (never blocks the request)
// requireClientId -> same, but answers 400 if the ID is missing (used by the history routes)

const VALID_ID = /^[A-Za-z0-9-]{8,64}$/; // e.g. a UUID: "3f2b8c1e-..."

export function readClientId(req, res, next) {
  const id = req.get("X-Client-Id");
  req.clientId = typeof id === "string" && VALID_ID.test(id) ? id : null;
  next();
}

export function requireClientId(req, res, next) {
  readClientId(req, res, () => {
    if (!req.clientId) {
      return res.status(400).json({ error: "Missing or invalid X-Client-Id header" });
    }
    next();
  });
}
