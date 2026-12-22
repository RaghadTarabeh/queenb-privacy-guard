import { useCallback, useEffect, useRef, useState } from "react";
import { getHistory, getStats, deleteScan, deleteAllScans } from "../api/historyApi.js";
import { useLanguage } from "../context/LanguageContext.jsx";
import { getSaveHistory, isSaveHistoryStored, setSaveHistory } from "../utils/historyPreference.js";
import { findingIcon, RISK_ICONS } from "../utils/findingInfo.js";
import { fill, formatDate, historyText, insightText, typeLabel } from "../utils/historyTranslations.js";
import "./HistoryPage.css";

const RISK_FILTERS = ["", "high", "medium", "low", "safe"]; // "" = all
const DATE_FILTERS = [
  { value: "", label: "anyTime" },
  { value: "7", label: "last7Days" },
  { value: "30", label: "last30Days" },
];

function errorCode(err) {
  return err?.code === "unreachable" ? "unreachable" : "unavailable";
}

function daysAgo(days) {
  if (!days) return "";
  const d = new Date();
  d.setDate(d.getDate() - Number(days));
  return d.toISOString();
}

export default function HistoryPage() {
  // Only the words depend on the language, so switching it never reloads the data or the filters.
  const { language } = useLanguage();
  const text = historyText(language);

  const [saveHistory, setSaveHistoryState] = useState(getSaveHistory);
  const [choiceStored, setChoiceStored] = useState(isSaveHistoryStored);
  const [stats, setStats] = useState(null);
  const [scans, setScans] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [dbConnected, setDbConnected] = useState(true);
  const [risk, setRisk] = useState("");
  const [type, setType] = useState("");
  const [period, setPeriod] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(""); // an error code, translated when shown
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
        if (id === latestLoad.current) setError(errorCode(err));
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
    setChoiceStored(setSaveHistory(on));
    setSaveHistoryState(on);
  }

  // Keep the switch right when she changes it, or clears the site's data, in another tab.
  useEffect(() => {
    const refresh = () => setSaveHistoryState(getSaveHistory());
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  async function handleDelete(id) {
    try {
      await deleteScan(id);
      load(1);
    } catch (err) {
      setError(errorCode(err));
    }
  }

  async function handleDeleteAll() {
    if (!window.confirm(text.confirmDeleteAll)) return;
    try {
      await deleteAllScans();
      load(1);
    } catch (err) {
      setError(errorCode(err));
    }
  }

  return (
    <section className="history" aria-label={text.historyTab}>
      {/* History ON / OFF */}
      <label className="history-toggle">
        <input type="checkbox" checked={saveHistory} onChange={toggleHistory} />
        <span>{text.saveHistory}</span>
      </label>
      <p className="history-hint">{text.privacy}</p>
      {!choiceStored && (
        <p className="status error" role="alert">{saveHistory ? text.notStoredOn : text.notStoredOff}</p>
      )}

      {!dbConnected && <p className="status">{text.noDatabase}</p>}
      {error && <p className="status error" role="alert">{text.errors[error]}</p>}

      {stats && stats.total > 0 && <HistoryStats stats={stats} text={text} />}

      {/* Filters */}
      {(stats?.total > 0 || hasFilters) && (
        <div className="filters">
          <div className="chips" role="group" aria-label={text.filterByRisk}>
            {RISK_FILTERS.map((value) => (
              <button
                key={value}
                type="button"
                className={`chip ${risk === value ? "active" : ""}`}
                aria-pressed={risk === value}
                onClick={() => setRisk(value)}
              >
                {value ? `${RISK_ICONS[value]} ${text.riskFilters[value]}` : text.all}
              </button>
            ))}
          </div>
          <div className="selects">
            <select value={type} onChange={(e) => setType(e.target.value)} aria-label={text.filterByType}>
              <option value="">{text.allTypes}</option>
              {(stats?.byType || []).map((t) => (
                <option key={t.type} value={t.type}>
                  {findingIcon(t.type)} {typeLabel(text, t.type)} ({t.count})
                </option>
              ))}
            </select>
            <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label={text.filterByTime}>
              {DATE_FILTERS.map((f) => (
                <option key={f.value} value={f.value}>
                  {text[f.label]}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* The list */}
      {loading && scans.length === 0 && <p className="status" role="status">{text.loading}</p>}

      {!loading && !error && scans.length === 0 && dbConnected && (
        <p className="empty">
          {hasFilters ? text.noMatches : saveHistory ? text.noScans : text.historyOff}
        </p>
      )}

      <ul className="scan-list" aria-label={text.scanList}>
        {scans.map((scan) => (
          <ScanCard key={scan._id} scan={scan} text={text} language={language} onDelete={handleDelete} />
        ))}
      </ul>

      {page < totalPages && (
        <button type="button" onClick={() => load(page + 1, true)} disabled={loading}>
          {loading ? text.loading : text.showMore}
        </button>
      )}

      {stats?.total > 0 && (
        <button type="button" className="danger" onClick={handleDeleteAll}>
          {text.deleteAll}
        </button>
      )}
    </section>
  );
}

export function HistoryStats({ stats, text }) {
  const topType = stats.byType?.[0]?.type;
  const insight = insightText(text, stats);
  return (
    <div className="stats" role="group" aria-label={text.statistics}>
      <div className="stat">
        <strong>{stats.total}</strong>
        <span>{text.photosChecked}</span>
      </div>
      <div className="stat">
        <strong>{stats.byRisk.high}</strong>
        <span>{text.highRiskPhotos}</span>
      </div>
      <div className="stat">
        <strong aria-hidden="true">{topType ? findingIcon(topType) : "–"}</strong>
        <span>{topType ? fill(text.mostFound, { type: typeLabel(text, topType) }) : text.nothingFoundYet}</span>
      </div>
      {insight && <p className="insight">{insight}</p>}
    </div>
  );
}

export function ScanCard({ scan, text, language, onDelete }) {
  const risk = Object.hasOwn(RISK_ICONS, scan.riskLevel) ? scan.riskLevel : "safe";
  const types = [...new Set(scan.findingTypes)];
  const date = formatDate(scan.createdAt, language);
  return (
    <li className={`scan-card scan-${risk}`}>
      <div className="scan-main">
        <span className="scan-risk">
          {RISK_ICONS[risk]} {text.risks[risk]}
        </span>
        <time dateTime={scan.createdAt}>{date}</time>
        <div className="scan-types">
          {types.length === 0
            ? text.nothingPersonal
            : types.map((t) => (
                <span key={t} className="type-tag">
                  {findingIcon(t)} {typeLabel(text, t)}
                </span>
              ))}
        </div>
      </div>
      <button
        type="button"
        className="icon-button"
        onClick={() => onDelete(scan._id)}
        aria-label={fill(text.deleteScan, { date })}
      >
        🗑️
      </button>
    </li>
  );
}
