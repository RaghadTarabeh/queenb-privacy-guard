import { useEffect, useRef, useState } from "react";
import {
  clearAllAreaHistory, createDetectedAreas, pushAreaHistory, undoAreaHistory,
} from "../../App.jsx";
import { scanImage } from "../../api/scanApi.js";
import ImagePreview from "../../components/ImagePreview.jsx";
import LanguageSelector from "../../components/LanguageSelector.jsx";
import Logo from "../../components/Logo.jsx";
import RiskReport from "../../components/RiskReport.jsx";
import ScanPreview from "../../components/ScanPreview.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";
import { BLUR_LEVELS, drawWithBlur } from "../../utils/blur.js";
import { historyText, typeLabel } from "../../utils/historyTranslations.js";
import {
  isCleanReport, isProtected, protectedFormat, readAutoCheck, saveAutoCheck,
} from "./photoRequest.js";
import { whatsappTranslations } from "./translations.js";

async function createProtectedFile(url, areas, type) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  drawWithBlur(canvas, image, areas, true);
  const format = protectedFormat(type);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, format.type, 0.92));
  if (!blob) throw new Error("The protected photo could not be created");
  return new File([blob], format.name, { type: format.type });
}

// status: "ask" -> "scanning" -> "done" or "failed". The photo is sent to our server only after
// the user presses the check button or has turned automatic checks on. The online AI check is
// never requested here.
export default function WhatsAppPanel({ file, onChoose }) {
  const { language } = useLanguage();
  const t = whatsappTranslations[language];
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState(() => (readAutoCheck() ? "scanning" : "ask"));
  const [auto, setAuto] = useState(readAutoCheck);
  const [report, setReport] = useState(null);
  const [areas, setAreas] = useState([]);
  const [history, setHistory] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const titleRef = useRef(null);
  const scanRef = useRef(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  useEffect(() => {
    if (auto) check();
    else titleRef.current?.focus();
    return () => scanRef.current?.abort();
  }, []);

  // The window is shorter while checking and grows when there is something to decide.
  useEffect(() => {
    onChoose({ action: "layout", full: status !== "scanning" });
    if (status !== "scanning") titleRef.current?.focus();
  }, [status, onChoose]);

  useEffect(() => {
    // Escape first closes the blur menu, which marks the event as handled, or the photo preview.
    function handleKeyDown(event) {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      onChoose({ action: "cancel" });
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onChoose]);

  async function check() {
    const controller = new AbortController();
    scanRef.current = controller;
    setStatus("scanning");
    try {
      // The browser blocks this frame from uploading a file that was picked on WhatsApp's page,
      // so a copy from memory is sent. The original file name stays private.
      const copy = new File([await file.arrayBuffer()], "photo", { type: file.type });
      const result = await scanImage(copy, { signal: controller.signal });
      if (auto && isCleanReport(result)) {
        onChoose({ action: "clean" });
        return;
      }
      setReport(result);
      // Every detected area starts fully covered. The user can change each one.
      // Areas drawn by hand after a failed check are kept.
      setAreas((drawn) => [
        ...drawn.map((area, index) => ({ ...area, id: `kept-${index}` })),
        ...createDetectedAreas(result.findings, BLUR_LEVELS.SOLID, []),
      ]);
      setHistory([]);
      setStatus("done");
    } catch {
      if (!controller.signal.aborted) setStatus("failed");
    }
  }

  function changeAuto(event) {
    setAuto(event.target.checked);
    saveAutoCheck(event.target.checked);
  }

  function apply(next) {
    setAreas(next.areas);
    setHistory(next.history);
  }

  async function useProtected() {
    setSaving(true);
    setSaveFailed(false);
    try {
      onChoose({ action: "protected", file: await createProtectedFile(url, areas, file.type) });
    } catch {
      setSaveFailed(true);
      setSaving(false);
    }
  }

  const reviewing = status === "done" || status === "failed";
  const foundTypes = [...new Set(report?.findings.map((finding) => finding.type))]
    .map((type) => typeLabel(historyText(language), type));
  const hasGps = report?.findings.some((finding) => finding.type === "gps");

  return (
    <main className="app wa-panel">
      <header className="app-header">
        <h1 ref={titleRef} tabIndex={-1}><Logo />Privacy Guard</h1>
        <LanguageSelector />
      </header>

      {status === "ask" && (
        <>
          <p>{t.intro}</p>
          {url && <img className="wa-photo" src={url} alt={t.photoAlt} />}
          <p className="wa-note">{t.consent}</p>
        </>
      )}

      {status === "scanning" && (
        <>
          <ScanPreview imageUrl={url} />
          <p className="wa-scanning" role="status">{t.checking}</p>
        </>
      )}
      {status === "done" && foundTypes.length > 0 && (
        <div className="wa-warning" role="alert">
          <strong>{t.alert}</strong>
          <p><bdi>{foundTypes.join(", ")}</bdi></p>
        </div>
      )}
      {status === "failed" && <p className="wa-warning" role="alert">{t.failed}</p>}

      {reviewing && (
        <>
          {url && (
            <ImagePreview
              imageUrl={url}
              areas={areas}
              defaultLevel={BLUR_LEVELS.SOLID}
              onAreasChange={(next) => apply(pushAreaHistory(areas, history, next))}
              onUndo={() => apply(undoAreaHistory(areas, history))}
              onClearAll={() => apply(clearAllAreaHistory(areas, history))}
              canUndo={history.length > 0}
            />
          )}
          {hasGps && <p className="wa-note">{t.gps}</p>}
          {report && <RiskReport report={report} />}
          <p className="wa-note">{t.canMiss}</p>
        </>
      )}

      {status !== "scanning" && (
        <label className="wa-auto">
          <input type="checkbox" checked={auto} onChange={changeAuto} />
          {t.auto}
        </label>
      )}

      {saveFailed && <p className="wa-warning" role="alert">{t.saveFailed}</p>}

      <div className="wa-actions">
        {(status === "ask" || status === "failed") && (
          <button type="button" className={status === "ask" ? "primary" : "secondary"} onClick={check}>
            {status === "ask" ? t.check : t.retry}
          </button>
        )}
        {reviewing && (
          <button
            type="button"
            className="primary"
            disabled={saving || !isProtected(areas, report?.findings)}
            onClick={useProtected}
          >
            {t.useProtected}
          </button>
        )}
        <button type="button" className="secondary" onClick={() => onChoose({ action: "original" })}>
          {t.useOriginal}
        </button>
        <button type="button" onClick={() => onChoose({ action: "cancel" })}>{t.cancel}</button>
      </div>
    </main>
  );
}
