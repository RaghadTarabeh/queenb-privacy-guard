import { useCallback, useEffect, useRef, useState } from "react";
import ImageUploader from "./components/ImageUploader.jsx";
import ImagePreview from "./components/ImagePreview.jsx";
import RiskReport from "./components/RiskReport.jsx";
import SettingsPanel from "./components/SettingsPanel.jsx";
import { scanImage } from "./api/scanApi.js";
import { BLUR_LEVELS } from "./utils/blur.js";
import { LanguageProvider, useLanguage } from "./context/LanguageContext.jsx";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "./utils/settings.js";
import { uiTranslations } from "./utils/uiTranslations.js";

function createDetectedAreas(
  findings,
  level = DEFAULT_SETTINGS.defaultLevel,
  skipTypes = DEFAULT_SETTINGS.skipTypes,
) {
  return findings
    .filter((finding) => finding.box)
    .map((finding, index) => ({
      id: `auto-${index}`,
      box: finding.box,
      type: finding.label || "Sensitive area",
      source: "auto",
      level,
      blurred: !skipTypes.includes(finding.type),
    }));
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}

function AppContent() {
  const { language } = useLanguage();
  const t = uiTranslations[language];
  const [imageUrl, setImageUrl] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [areas, setAreas] = useState([]);
  const [history, setHistory] = useState([]);
  const [settings, setSettings] = useState(null);
  const [settingsLoadError, setSettingsLoadError] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const settingsButtonRef = useRef(null);

  useEffect(() => {
    let active = true;
    loadSettings().then((loadedSettings) => {
      if (active) setSettings(loadedSettings);
    }).catch(() => {
      if (active) setSettingsLoadError(true);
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
  }, []);

  async function handleSelect(file) {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl(URL.createObjectURL(file));
    setReport(null);
    setAreas([]);
    setHistory([]);
    setError("");
    setLoading(true);

    try {
      const nextReport = await scanImage(file);
      setReport(nextReport);
      setAreas(createDetectedAreas(
        nextReport.findings,
        settings?.defaultLevel ?? DEFAULT_SETTINGS.defaultLevel,
        Array.isArray(settings?.skipTypes) ? settings.skipTypes : DEFAULT_SETTINGS.skipTypes,
      ));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function updateAreas(nextAreas) {
    setHistory((prev) => [...prev, areas]);
    setAreas(nextAreas);
  }

  function undo() {
    if (!history.length) return;
    setAreas(history[history.length - 1]);
    setHistory((prev) => prev.slice(0, -1));
  }

  return (
    <main className="app">
      <header className="app-header">
        <div className="app-header-title">
          <h1>👑 QueenB Privacy Guard</h1>
          <p>Check your photo before you post it</p>
        </div>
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
      </header>

      {settings && (
        <SettingsPanel
          settings={settings}
          isOpen={isSettingsOpen}
          onSave={handleSettingsSave}
          onClose={closeSettings}
          triggerRef={settingsButtonRef}
        />
      )}

      <ImageUploader onSelect={handleSelect} disabled={loading} />

      {settingsLoadError && <p className="status error" role="alert">{t.settingsLoadError}</p>}
      {loading && <p className="status">Checking your photo...</p>}
      {error && <p className="status error">{error}</p>}

      {report && (
        <>
          <RiskReport report={report} />
          <ImagePreview
            imageUrl={imageUrl}
            areas={areas}
            onAreasChange={updateAreas}
            onUndo={undo}
            canUndo={history.length > 0}
            defaultLevel={settings?.defaultLevel ?? BLUR_LEVELS.SOLID}
          />
        </>
      )}
    </main>
  );
}