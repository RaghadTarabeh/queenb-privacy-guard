import { useCallback, useEffect, useRef, useState } from "react";
import { getHistory, getStats, deleteScan, deleteAllScans } from "../api/historyApi.js";
import { getSaveHistory, setSaveHistory } from "../utils/historyPreference.js";
import { findingInfo, RISK_INFO } from "../utils/findingInfo.js";
import "./HistoryPage.css";

const RISK_FILTERS = [
  { value: "", label: "All" },
  { value: "high", label: "🔴 High" },
  { value: "medium", label: "🟡 Medium" },
  { value: "low", label: "🔵 Low" },
  { value: "safe", label: "🟢 Safe" },
];

const DATE_FILTERS = [
  { value: "", label: "Any time" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
];

function daysAgo(days) {
  if (!days) return "";
  const d = new Date();
  d.setDate(d.getDate() - Number(days));
  return d.toISOString();
}

export default function HistoryPage() {
  const [saveHistory, setSaveHistoryState] = useState(getSaveHistory);
  const [stats, setStats] = useState(null);
  const [scans, setScans] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [dbConnected, setDbConnected] = useState(true);
  const [risk, setRisk] = useState("");
  const [type, setType] = useState("");
  const [period, setPeriod] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const latestLoad = useRef(0); // ignores slow answers for filters she already changed

  const filters = { riskLevel: risk, type, from: daysAgo(period) };
  const hasFilters = Boolean(risk || type || period);

  // Loads page 1 (or the next page, when append is true)
  const load = useCallback(
    async (nextPage = 1, append = false) => {
      const id = ++latestLoad.current;
      setLoading(true);
      setError("");
      try {
        const [history, newStats] = await Promise.all([
          getHistory(filters, nextPage),
          nextPage === 1 ? getStats() : Promise.resolve(null),
        ]);
        if (id !== latestLoad.current) return;
        setScans((old) => (append ? [...old, ...history.scans] : history.scans));
        setPage(history.page);
        setTotalPages(history.totalPages);
        setDbConnected(history.dbConnected !== false);
        if (newStats) setStats(newStats);
      } catch (err) {
        if (id === latestLoad.current) setError(err.message);
      } finally {
        if (id === latestLoad.current) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [risk, type, period]
  );

  useEffect(() => {
    load(1);
  }, [load]);

  function toggleHistory() {
    const on = !saveHistory;
    setSaveHistory(on);
    setSaveHistoryState(on);
  }

  async function handleDelete(id) {
    try {
      await deleteScan(id);
      load(1);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteAll() {
    if (!window.confirm("Delete ALL your scan history? This can't be undone.")) return;
    try {
      await deleteAllScans();
      load(1);
    } catch (err) {
      setError(err.message);
    }
  }

  const topType = stats?.byType?.[0];

  return (
    <section className="history">
      {/* History ON / OFF */}
      <label className="history-toggle">
        <input type="checkbox" checked={saveHistory} onChange={toggleHistory} />
        <span>Save my scan history</span>
      </label>
      <p className="history-hint">We save only the result (like "phone number found"), never your photo or the number itself. Turning this off keeps old scans until you delete them.</p>

      {!dbConnected && <p className="status">History needs a database. Ask the team to add MONGO_URI to server/.env.</p>}
      {error && <p className="status error">{error}</p>}

      {/* Statistics */}
      {stats && stats.total > 0 && (
        <div className="stats">
          <div className="stat">
            <strong>{stats.total}</strong>
            <span>photos checked</span>
          </div>
          <div className="stat">
            <strong>{stats.byRisk.high}</strong>
            <span>high risk</span>
          </div>
          <div className="stat">
            <strong>{topType ? findingInfo(topType.type).icon : "–"}</strong>
            <span>{topType ? `most found: ${findingInfo(topType.type).label}` : "nothing found yet"}</span>
          </div>
          {stats.insight && <p className="insight">{stats.insight}</p>}
        </div>
      )}

      {/* Filters */}
      {(stats?.total > 0 || hasFilters) && (
        <div className="filters">
          <div className="chips">
            {RISK_FILTERS.map((f) => (
              <button
                key={f.value}
                className={`chip ${risk === f.value ? "active" : ""}`}
                onClick={() => setRisk(f.value)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="selects">
            <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Type of information">
              <option value="">All types</option>
              {(stats?.byType || []).map((t) => (
                <option key={t.type} value={t.type}>
                  {findingInfo(t.type).icon} {findingInfo(t.type).label} ({t.count})
                </option>
              ))}
            </select>
            <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Time">
              {DATE_FILTERS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* The list */}
      {loading && scans.length === 0 && <p className="status">Loading...</p>}

      {!loading && !error && scans.length === 0 && dbConnected && (
        <p className="empty">
          {hasFilters
            ? "No scans match these filters."
            : saveHistory
              ? "No scans yet. Scan a photo and it will show up here."
              : "History is off. Turn it on to follow your progress."}
        </p>
      )}

      <ul className="scan-list">
        {scans.map((scan) => {
          const riskInfo = RISK_INFO[scan.riskLevel] || RISK_INFO.safe;
          const types = [...new Set(scan.findingTypes)];
          return (
            <li key={scan._id} className={`scan-card scan-${scan.riskLevel}`}>
              <div className="scan-main">
                <span className="scan-risk">
                  {riskInfo.icon} {riskInfo.label}
                </span>
                <time dateTime={scan.createdAt}>{new Date(scan.createdAt).toLocaleString()}</time>
                <div className="scan-types">
                  {types.length === 0
                    ? "Nothing personal found"
                    : types.map((t) => (
                        <span key={t} className="type-tag" title={findingInfo(t).label}>
                          {findingInfo(t).icon} {findingInfo(t).label}
                        </span>
                      ))}
                </div>
              </div>
              <button className="icon-button" onClick={() => handleDelete(scan._id)} aria-label="Delete this scan">
                🗑️
              </button>
            </li>
          );
        })}
      </ul>

      {page < totalPages && (
        <button onClick={() => load(page + 1, true)} disabled={loading}>
          {loading ? "Loading..." : "Show more"}
        </button>
      )}

      {stats?.total > 0 && (
        <button className="danger" onClick={handleDeleteAll}>
          Delete all my history
        </button>
      )}
    </section>
  );
}
