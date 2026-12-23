import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../context/LanguageContext.jsx";
import { historyText, typeLabel, fill } from "../utils/historyTranslations.js";
import { scanVideo, videoResultStatuses } from "../utils/videoScan.js";
import { uiTranslations } from "../utils/uiTranslations.js";

export default function VideoScanner({ disabled = false }) {
  const { language } = useLanguage();
  const t = uiTranslations[language].video;
  const videoRef = useRef(null);
  const controllerRef = useRef(null);
  const operationRef = useRef(0);
  const objectUrlRef = useRef(null);
  const findingSeekTimestampRef = useRef(null);
  const [videoUrl, setVideoUrl] = useState(null);
  const [result, setResult] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [currentTimestamp, setCurrentTimestamp] = useState(0);
  const [progress, setProgress] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [error, setError] = useState("");
  const [thumbnailUrls, setThumbnailUrls] = useState([]);
  const selectedFinding = result?.findings[selectedIndex];
  const resultStatuses = result ? videoResultStatuses(result) : [];
  const currentBoxes = selectedFinding?.frames
    .find((frame) => frame.timestamp === currentTimestamp)?.boxes.filter(Boolean) ?? [];

  useEffect(() => () => {
    operationRef.current++;
    controllerRef.current?.abort();
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  }, []);

  useEffect(() => {
    const urls = (result?.findings ?? []).map((finding) => (
      finding.thumbnail ? URL.createObjectURL(finding.thumbnail) : null
    ));
    setThumbnailUrls(urls);
    return () => urls.forEach((url) => url && URL.revokeObjectURL(url));
  }, [result]);

  async function handleSelect(event) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || disabled) return;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const operation = ++operationRef.current;
    const nextUrl = URL.createObjectURL(file);
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = nextUrl;
    setVideoUrl(nextUrl);
    setResult(null);
    findingSeekTimestampRef.current = null;
    setSelectedIndex(-1);
    setCurrentTimestamp(0);
    setProgress({ phase: "extracting", completed: 0, total: 0 });
    setIsScanning(true);
    setIsCancelling(false);
    setError("");

    try {
      const nextResult = await scanVideo(file, {
        signal: controller.signal,
        onProgress: setProgress,
      });
      if (operation !== operationRef.current) return;
      setResult(nextResult);
    } catch (scanError) {
      if (operation !== operationRef.current) return;
      setError(scanError.message === "Videos longer than 15 seconds are not supported."
        ? t.tooLong
        : t.readError);
    } finally {
      if (operation === operationRef.current) {
        controllerRef.current = null;
        setIsScanning(false);
        setIsCancelling(false);
      }
    }
  }

  function cancelScan() {
    if (!controllerRef.current) return;
    setIsCancelling(true);
    controllerRef.current.abort();
  }

  function selectFinding(index, finding) {
    setSelectedIndex(index);
    setCurrentTimestamp(finding.startTimestamp);
    if (videoRef.current) {
      videoRef.current.pause();
      findingSeekTimestampRef.current = finding.startTimestamp;
      videoRef.current.currentTime = finding.startTimestamp;
    }
  }

  function clearSelectedFinding() {
    findingSeekTimestampRef.current = null;
    setSelectedIndex(-1);
  }

  function handleSeeking() {
    const expectedTimestamp = findingSeekTimestampRef.current;
    findingSeekTimestampRef.current = null;
    if (expectedTimestamp !== null &&
        Math.abs(videoRef.current.currentTime - expectedTimestamp) < 0.001) return;
    setSelectedIndex(-1);
  }

  function handleTimeUpdate() {
    if (videoRef.current) setCurrentTimestamp(Math.floor(videoRef.current.currentTime));
  }

  return (
    <section className="video-scanner" aria-labelledby="video-scanner-title">
      <h2 id="video-scanner-title">{t.title}</h2>
      <label className={`uploader video-selector${disabled || isScanning ? " disabled" : ""}`}>
        <input
          type="file"
          accept="video/*"
          onChange={handleSelect}
          disabled={disabled || isScanning}
        />
        <span className="uploader-icon" aria-hidden="true">▶</span>
        <span>{t.choose}</span>
      </label>

      <aside className="video-notices" aria-label={t.notices}>
        <p>{t.sampledOnly}</p>
        <p>{t.noAudio}</p>
        <p>{t.notSafety}</p>
      </aside>

      {isScanning && (
        <div className="video-progress" role="status" aria-live="polite">
          <p>
            {isCancelling
              ? t.cancelling
              : progress?.phase === "scanning"
                ? fill(t.progress, progress)
                : t.preparing}
          </p>
          {progress?.phase === "scanning" && progress.total > 0 && (
            <progress value={progress.completed} max={progress.total} />
          )}
          <button type="button" className="secondary" onClick={cancelScan} disabled={isCancelling}>
            {t.cancel}
          </button>
        </div>
      )}

      {error && <p className="video-error" role="alert">{error}</p>}

      {videoUrl && (
        <div className="video-result">
          <div className="video-player">
            <video
              ref={videoRef}
              src={videoUrl}
              controls
              aria-label={t.player}
              onPlay={clearSelectedFinding}
              onSeeking={handleSeeking}
              onTimeUpdate={handleTimeUpdate}
            />
            {currentBoxes.map((box, index) => (
              <div
                key={`${selectedIndex}-${currentTimestamp}-${index}`}
                className="video-detection-box"
                style={{
                  left: `${box.x * 100}%`,
                  top: `${box.y * 100}%`,
                  width: `${box.width * 100}%`,
                  height: `${box.height * 100}%`,
                }}
                aria-hidden="true"
              />
            ))}
          </div>

          {result && (
            <section className="video-findings" aria-label={t.results}>
              {resultStatuses.map((status) => (
                <p key={status} role="status">{t[status]}</p>
              ))}
              {result.findings.length > 0 && (
                <ul>
                  {result.findings.map((finding, index) => {
                    const label = finding.suggested
                      ? t.possibleScreen
                      : typeLabel(historyText(language), finding.type);
                    return (
                      <li key={`${finding.type}-${finding.startTimestamp}-${index}`}>
                        <button
                          type="button"
                          className={`video-finding${selectedIndex === index ? " selected" : ""}`}
                          aria-label={fill(t.findingAria, {
                            type: label,
                            start: finding.startTimestamp,
                            end: finding.endTimestamp,
                          })}
                          aria-pressed={selectedIndex === index}
                          onClick={() => selectFinding(index, finding)}
                        >
                          {thumbnailUrls[index] && (
                            <img className="video-finding-thumbnail" src={thumbnailUrls[index]} alt="" />
                          )}
                          <span className="video-finding-copy">
                            <span>{label}</span>
                            <bdi>{fill(t.timeRange, {
                              start: finding.startTimestamp,
                              end: finding.endTimestamp,
                            })}</bdi>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {result.failures.length > 0 && (
                <div className="video-failures">
                  <h3>{t.frameFailures}</h3>
                  <ul>
                    {result.failures.map((failure, index) => (
                      <li key={`${failure.timestamp}-${index}`}>
                        {fill(t.frameFailure, { timestamp: failure.timestamp })}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </section>
  );
}
