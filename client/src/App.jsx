import { useState } from "react";
import ImageUploader from "./components/ImageUploader.jsx";
import ImagePreview from "./components/ImagePreview.jsx";
import RiskReport from "./components/RiskReport.jsx";
import { scanImage } from "./api/scanApi.js";
import { BLUR_LEVELS } from "./utils/blur.js";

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
      setAreas(createDetectedAreas(nextReport.findings));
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
      <header>
        <h1>👑 QueenB Privacy Guard</h1>
        <p>Check your photo before you post it</p>
      </header>

      <ImageUploader onSelect={handleSelect} disabled={loading} />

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
          />
        </>
      )}
    </main>
  );
}