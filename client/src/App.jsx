
import { useCallback, useEffect, useRef, useState } from "react";
import ImageUploader from "./components/ImageUploader.jsx";
import ImagePreview from "./components/ImagePreview.jsx";
import RiskReport, { ScanStatus } from "./components/RiskReport.jsx";
import SettingsPanel from "./components/SettingsPanel.jsx";
import { ScanError, getServerInfo, scanImage } from "./api/scanApi.js";
import { latestScan } from "./utils/latestScan.js";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "./utils/settings.js";
import Advisor from "./components/Advisor.jsx";
import { LanguageProvider, useLanguage } from "./context/LanguageContext.jsx";
import LanguageSelector from "./components/LanguageSelector.jsx";
import HistoryPage from "./components/HistoryPage.jsx";
import PageTabs from "./components/PageTabs.jsx";
import { appText, SCAN_FAILED } from "./utils/appTranslations.js";
import { uiTranslations } from "./utils/uiTranslations.js";
import ScanPreview from "./components/ScanPreview.jsx";
import VideoScanner from "./components/VideoScanner.jsx";

export function createDetectedAreas(
  findings,
  level = DEFAULT_SETTINGS.defaultLevel,
  skipTypes = DEFAULT_SETTINGS.skipTypes,
) {
  const normalizedSkipTypes = Array.isArray(skipTypes) ? skipTypes : DEFAULT_SETTINGS.skipTypes;
  return findings
    .filter((finding) => finding.box)
    .map((finding, index) => ({
      id: `auto-${index}`,
      box: finding.box,
      type: finding.label || "Sensitive area",
      findingType: finding.type,
      source: "auto",
      level,
      blurred: !normalizedSkipTypes.includes(finding.type),
      ...(Number.isFinite(finding.confidence) && { confidence: finding.confidence }),
    }));
}

export function pushAreaHistory(areas, history, nextAreas) {
  return { areas: nextAreas, history: [...history, areas] };
}

export function undoAreaHistory(areas, history) {
  if (!history.length) return { areas, history };
  return {
    areas: history[history.length - 1],
    history: history.slice(0, -1),
  };
}

export function clearAllAreaHistory(areas, history) {
  if (!areas.length) return { areas, history };
  return { areas: [], history: [...history, areas] };
}

// App only provides the language, so every word below it can follow the choice.
export default function App() {
  return (
    <LanguageProvider>
      <PrivacyGuard />
    </LanguageProvider>
  );
}

function PrivacyGuard() {
  const { language } = useLanguage();
  const t = uiTranslations[language];
  const [imageUrl, setImageUrl] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("scan"); // "scan" or "history"
  const [areas, setAreas] = useState([]);
  const [history, setHistory] = useState([]);
  const [visionAvailable, setVisionAvailable] = useState(false);
  const [allowExternalAI, setAllowExternalAI] = useState(false); // off until the user ticks it
  const [nextScan] = useState(latestScan);
  const [settings, setSettings] = useState(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const settingsButtonRef = useRef(null);
  const savedNoteRef = useRef(null);
  const savedNoteTimerRef = useRef(null);

  // Ask the server whether the online AI check is available
  useEffect(() => {
    getServerInfo().then((info) =>
      setVisionAvailable(info.visionAvailable)
    );
  }, []);

  useEffect(() => {
    let active = true;
    loadSettings().then((loadedSettings) => {
      if (active) setSettings(loadedSettings);
    });
    return () => {
      active = false;
    };
  }, []);

  const closeSettings = useCallback(() => setIsSettingsOpen(false), []);

  const handleSettingsSave = useCallback(async (draft) => {
    const savedSettings = await saveSettings(draft);
    setSettings(savedSettings);
    setIsSettingsOpen(false);

    const note = savedNoteRef.current;
    if (note) {
      clearTimeout(savedNoteTimerRef.current);
      note.classList.add("is-visible");
      savedNoteTimerRef.current = setTimeout(
        () => note.classList.remove("is-visible"),
        1500
      );
    }
  }, []);

  async function handleSelect(file) {
    const consent = visionAvailable && allowExternalAI;
    const scan = nextScan();
    setAllowExternalAI(false);

    if (imageUrl) URL.revokeObjectURL(imageUrl);

    setImageUrl(URL.createObjectURL(file));
    setReport(null);
    setAreas([]);
    setHistory([]);
    setError("");
    setLoading(true);

    try {
      const nextReport = await scanImage(file, {
        allowExternalAI: consent,
        signal: scan.signal,
      });

      // A newer photo was chosen meanwhile: never show this result on it.
      if (!scan.isCurrent()) return;

      // Validate findings before using the scan report.
      if (
        !Array.isArray(nextReport?.findings) ||
        nextReport.findings.some(
          (f) => !f || typeof f !== "object" || Array.isArray(f)
        )
      ) {
        throw new Error("Invalid report");
      }

      // Keep the request flag with this result, independent of the next checkbox.
      setReport({ ...nextReport, visionRequested: consent });

      setAreas(createDetectedAreas(
        nextReport.findings,
        settings?.defaultLevel ?? DEFAULT_SETTINGS.defaultLevel,
        Array.isArray(settings?.skipTypes)
          ? settings.skipTypes
          : DEFAULT_SETTINGS.skipTypes,
      ));
    } catch (err) {
      if (!scan.isCurrent()) return;

      setError(
        err instanceof ScanError
          ? err.message
          : SCAN_FAILED
      );
    } finally {
      if (scan.isCurrent()) setLoading(false);
    }
  }

  function updateAreas(nextAreas) {
    const next = pushAreaHistory(areas, history, nextAreas);
    setHistory(next.history);
    setAreas(next.areas);
  }

  function undo() {
    const next = undoAreaHistory(areas, history);
    setAreas(next.areas);
    setHistory(next.history);
  }

  function clearAll() {
    const next = clearAllAreaHistory(areas, history);
    setAreas(next.areas);
    setHistory(next.history);
  }

  return (
    <main className={tab === "history" ? "app is-history" : report ? "app has-results" : "app"}>
      <header className="app-header">
        <div className="app-header-title">
          <h1>
            <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 8V6a2 2 0 0 1 2-2h2m8 0h2a2 2 0 0 1 2 2v2m0 8v2a2 2 0 0 1-2 2h-2m-8 0H6a2 2 0 0 1-2-2v-2M6.5 12s2-4 5.5-4 5.5 4 5.5 4-2 4-5.5 4-5.5-4-5.5-4ZM12 12h.01" />
            </svg>
            Privacy Guard
          </h1>
          <p>{appText(language).subtitle}</p>
        </div>

        <LanguageSelector />

        <div className="settings-action">
          <button
            ref={settingsButtonRef}
            className="settings-trigger"
            type="button"
            aria-label={t.settings}
            aria-expanded={isSettingsOpen}
            aria-controls="settings-panel"
            disabled={!settings}
            onClick={() => setIsSettingsOpen((open) => !open)}
          >
            <span aria-hidden="true">⚙</span>
          </button>
          <span
            ref={savedNoteRef}
            className="settings-saved-note"
            role="status"
            aria-live="polite"
          >
            {t.saved}
          </span>
        </div>
      </header>

      <PageTabs tab={tab} onChange={setTab} />

      {/* Loads fresh data every time the tab opens */}
      {tab === "history" && <HistoryPage />}

      {settings && (
        <SettingsPanel
          settings={settings}
          isOpen={isSettingsOpen}
          onSave={handleSettingsSave}
          onClose={closeSettings}
          triggerRef={settingsButtonRef}
        />
      )}

      <ImageUploader
        onSelect={handleSelect}
        disabled={loading || !settings}
        visionAvailable={visionAvailable}
        allowExternalAI={allowExternalAI}
        onAllowExternalAIChange={setAllowExternalAI}
      />

      {loading && <ScanPreview imageUrl={imageUrl} />}

      {!report && (
        <RiskReport report={report} loading={loading} />
      )}

      {error && <ScanStatus error={error} />}

      {report && (
        <>
          <div className="scan-results-column">
            <RiskReport report={report} loading={loading} />

            <Advisor report={report} />
          </div>

          <div className="scan-photo">
            <ImagePreview
              imageUrl={imageUrl}
              areas={areas}
              defaultLevel={settings?.defaultLevel ?? DEFAULT_SETTINGS.defaultLevel}
              onAreasChange={updateAreas}
              onUndo={undo}
              onClearAll={clearAll}
              canUndo={history.length > 0}
            />
          </div>
        </>
      )}

      <VideoScanner disabled={!settings} />
    </main>
  );
}
