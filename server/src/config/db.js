import mongoose from "mongoose";

// Fixed internal codes for a database that is not available. Only the code is
// logged: never the driver message, URI, host, address or credentials.
// A code names the failure the driver reported, not its cause: a timeout can
// come from a blocked port, an IP access list or a slow network alike.
export const DB_DIAGNOSTICS = Object.freeze([
  "db_not_configured", "db_invalid_uri", "db_dns", "db_auth", "db_tls",
  "db_timeout", "db_server_selection", "db_unknown",
]);

const DNS_CODES = new Set(["ENOTFOUND", "EAI_AGAIN", "ESERVFAIL", "ENODATA", "EREFUSED", "ETIMEOUT"]);
const AUTH_CODES = new Set([18, 8000]);

function isDns(error) {
  return DNS_CODES.has(error?.code) && /^(?:querySrv|queryTxt|getaddrinfo)$/.test(error?.syscall ?? "");
}

function isTls(error) {
  return typeof error?.code === "string" && /^(?:ERR_SSL_|ERR_TLS_)|CERT/.test(error.code);
}

// The error, its causes and each server's last error after server selection.
function related(error) {
  const found = [], queue = [error];
  while (queue.length && found.length < 20) {
    const item = queue.shift();
    if (!item || typeof item !== "object" || found.includes(item)) continue;
    found.push(item);
    queue.push(item.cause);
    for (const server of item.reason?.servers?.values?.() ?? []) queue.push(server?.error);
  }
  return found;
}

export function classifyDbError(error) {
  try {
    return classify(error);
  } catch {
    return "db_unknown";
  }
}

function classify(error) {
  const errors = related(error);
  if (errors.some(e => e.name === "MongoParseError")) return "db_invalid_uri";
  if (errors.some(isDns)) return "db_dns";
  if (errors.some(e => e.name === "MongoServerError" &&
      (AUTH_CODES.has(e.code) || e.codeName === "AuthenticationFailed"))) return "db_auth";
  if (errors.some(isTls)) return "db_tls";
  if (/ServerSelectionError$/.test(error?.name ?? "")) {
    const servers = errors.slice(1).filter(e => /^Mongo/.test(e.name ?? ""));
    return servers.length && servers.every(e => e.name === "MongoNetworkTimeoutError")
      ? "db_timeout" : "db_server_selection";
  }
  if (errors.some(e => e.name === "MongoNetworkTimeoutError")) return "db_timeout";
  return "db_unknown";
}

export async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.warn("MONGO_URI is empty: running WITHOUT a database (scans will not be saved). [db_not_configured]");
    return;
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, socketTimeoutMS: 5000 });
    console.log("Connected to MongoDB");
  } catch (error) {
    console.warn(`Database unavailable (${classifyDbError(error)}). Scans can continue without storage.`);
  }
}

export function isDBConnected() {
  return mongoose.connection.readyState === 1;
}
