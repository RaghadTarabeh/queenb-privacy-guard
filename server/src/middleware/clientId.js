// Reads the anonymous ID that the app sends in the "X-Anonymous-Client-ID" header.
// We have no login, so this ID is how we know which history belongs to whom.
//
// readHistoryOwner -> sets req.historyClientId ONLY if she turned history on for this scan
//                     (X-Save-History: true). It never blocks a scan.
// requireClientId  -> sets req.clientId, or answers 400 (used by the history routes)

const VALID_ID = /^[A-Za-z0-9-]{8,64}$/; // e.g. a UUID: "3f2b8c1e-..."

function clientIdFrom(req) {
  const id = req.get("X-Anonymous-Client-ID");
  return typeof id === "string" && VALID_ID.test(id) ? id : null;
}

export function readHistoryOwner(req, res, next) {
  if (req.get("X-Save-History") === "true") req.historyClientId = clientIdFrom(req);
  next();
}

export function requireClientId(req, res, next) {
  req.clientId = clientIdFrom(req);
  if (!req.clientId) {
    return res.status(400).json({ error: "Missing or invalid X-Anonymous-Client-ID header" });
  }
  next();
}
