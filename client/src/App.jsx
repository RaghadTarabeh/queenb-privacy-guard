import { useState } from "react";
import ImageUploader from "./components/ImageUploader.jsx";
import ImagePreview from "./components/ImagePreview.jsx";
import RiskReport from "./components/RiskReport.jsx";
import HistoryPage from "./components/HistoryPage.jsx";
import { scanImage } from "./api/scanApi.js";

export default function App() {
  const [imageUrl, setImageUrl] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("scan"); // "scan" or "history"

  async function handleSelect(file) {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl(URL.createObjectURL(file));
    setReport(null);
    setError("");
    setLoading(true);

    try {
      setReport(await scanImage(file));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app">
      <header>
        <h1>👑 QueenB Privacy Guard</h1>
        <p>Check your photo before you post it</p>
      </header>

      <nav className="tabs">
        <button className={tab === "scan" ? "active" : ""} onClick={() => setTab("scan")}>
          🔍 Scan
        </button>
        <button className={tab === "history" ? "active" : ""} onClick={() => setTab("history")}>
          📊 My history
        </button>
      </nav>

      {/* "hidden" keeps the scan on screen when she comes back from the history tab */}
      <div hidden={tab !== "scan"}>
        <ImageUploader onSelect={handleSelect} disabled={loading} />

        {loading && <p className="status">Checking your photo...</p>}
        {error && <p className="status error">{error}</p>}

        {report && (
          <>
            <RiskReport report={report} />
            <ImagePreview imageUrl={imageUrl} findings={report.findings} />
          </>
        )}
      </div>

      {/* The history page loads fresh data every time the tab opens */}
      {tab === "history" && <HistoryPage />}
    </main>
  );
}
