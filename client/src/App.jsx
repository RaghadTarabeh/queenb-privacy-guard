
import { useEffect, useState } from "react";
import ImageUploader from "./components/ImageUploader.jsx";
import ImagePreview from "./components/ImagePreview.jsx";
import RiskReport, { ScanStatus } from "./components/RiskReport.jsx";
import { ScanError, getServerInfo, scanImage } from "./api/scanApi.js";
import { BLUR_LEVELS } from "./utils/blur.js";
import Advisor from "./components/Advisor.jsx";
import { LanguageProvider } from "./context/LanguageContext.jsx";
import LanguageSelector from "./components/LanguageSelector.jsx";

function createDetectedAreas(findings) {
  return findings
    .filter((finding) => finding.box)
    .map((finding, index) => ({
      id: `auto-${index}`,
      box: finding.box,
      type: finding.label || "Sensitive area",
      source: "auto",
      level: BLUR_LEVELS.SOLID,
    }));
}

export default function App() {
  const [imageUrl, setImageUrl] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [areas, setAreas] = useState([]);
  const [history, setHistory] = useState([]);
  const [visionAvailable, setVisionAvailable] = useState(false);
  const [allowExternalAI, setAllowExternalAI] = useState(false);

  // Ask the server whether the online AI check is available
  useEffect(() => {
    getServerInfo().then((info) =>
      setVisionAvailable(info.visionAvailable)
    );
  }, []);

  async function handleSelect(file) {
    const consent = visionAvailable && allowExternalAI;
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
      });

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
      setAreas(createDetectedAreas(nextReport.findings));
    } catch (err) {
      setError(
        err instanceof ScanError
          ? err.message
          : "We couldn't check this photo. Choose it again to retry."
      );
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

  function clearAll() {
    if (!areas.length) return;
    setHistory((prev) => [...prev, areas]);
    setAreas([]);
  }

  return (
    <LanguageProvider>
      <main className={report ? "app has-results" : "app"}>
        <header>
          <LanguageSelector />
          <h1>👑 QueenB Privacy Guard</h1>
          <p>Check your photo before you post it</p>
        </header>

        <ImageUploader
          onSelect={handleSelect}
          disabled={loading}
          visionAvailable={visionAvailable}
          allowExternalAI={allowExternalAI}
          onAllowExternalAIChange={setAllowExternalAI}
        />

        <RiskReport report={report} loading={loading} />

        {error && <ScanStatus error={error} />}

        {report && (
          <>
            <div className="scan-photo">
              <ImagePreview
                imageUrl={imageUrl}
                areas={areas}
                onAreasChange={updateAreas}
                onUndo={undo}
                onClearAll={clearAll}
                canUndo={history.length > 0}
              />
            </div>

            <Advisor findings={report.findings} />
          </>
        )}
      </main>
    </LanguageProvider>
  );
}
