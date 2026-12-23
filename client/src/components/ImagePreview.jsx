import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../context/LanguageContext.jsx";
import {
  BLUR_LEVELS,
  createExportBlob,
  drawWithBlur,
  downloadBlob,
  downloadCanvas,
} from "../utils/blur.js";
import { uiTranslations } from "../utils/uiTranslations.js";
import { historyText, typeLabel } from "../utils/historyTranslations.js";
import { keepTagsReadable } from "../utils/tagLayout.js";
import BlurPopover from "./BlurPopover.jsx";
import "./BoxTag.css";

const MIN_DRAG_SIZE = 0.01;

function getRelativePoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
  };
}

function getDragBox(start, end) {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

export function createManualArea(box, id, level) {
  return {
    id,
    box,
    type: "Manual area",
    source: "manual",
    level,
    blurred: true,
  };
}

// Keeps the tag inside the photo: under a box near the top, right-aligned on the right half.
export function boxTagClass({ x, y, width }) {
  return `box-tag${y < 0.07 ? " is-below" : ""}${x + width / 2 > 0.5 ? " is-right" : ""}`;
}

// English keeps the full name from the report. The other languages use the short name on the frame.
export function areaName(area, language) {
  if (area.source === "manual") return uiTranslations[language].manualArea;
  return language === "en" ? area.type : typeLabel(historyText(language), area.findingType);
}

export default function ImagePreview({
  imageUrl,
  areas,
  onAreasChange,
  onUndo,
  onClearAll,
  canUndo,
  defaultLevel,
}) {
  const { language } = useLanguage();
  const t = uiTranslations[language];
  const imgRef = useRef(null);
  const canvasRef = useRef(null);
  const canvasWrapRef = useRef(null);
  const previewDialogRef = useRef(null);
  const previewButtonRef = useRef(null);
  const activeTriggerRef = useRef(null);
  const pendingFocusRef = useRef(null);
  const manualIdRef = useRef(0);
  const exportOperationRef = useRef(null);
  const activePreviewRef = useRef(null);
  const nextExportIdRef = useRef(0);

  const [dragStart, setDragStart] = useState(null);
  const [dragEnd, setDragEnd] = useState(null);
  const [openAreaId, setOpenAreaId] = useState(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewBlob, setPreviewBlob] = useState(null);
  const [exportError, setExportError] = useState(false);
  const openArea = areas.find((area) => area.id === openAreaId);
  const dragBox = dragStart && dragEnd ? getDragBox(dragStart, dragEnd) : null;

  function redraw() {
    const img = imgRef.current;
    if (!img || !img.complete) return;
    drawWithBlur(canvasRef.current, img, areas);
  }

  useEffect(() => {
    if (canvasWrapRef.current) return keepTagsReadable(canvasWrapRef.current);
  }, [areas, language]);

  useEffect(redraw, [areas, imageUrl]);

  useEffect(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(redraw);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [areas, imageUrl]);

  useEffect(() => {
    const dialog = previewDialogRef.current;
    if (isPreviewOpen) {
      if (!dialog.open) dialog.showModal();
      dialog.querySelector("button:not([disabled])")?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isPreviewOpen]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => () => {
    activePreviewRef.current = null;
    exportOperationRef.current = null;
  }, []);

  useEffect(() => {
    if (openAreaId || !pendingFocusRef.current) return;
    pendingFocusRef.current.focus();
    pendingFocusRef.current = null;
  }, [openAreaId]);

  useEffect(() => {
    if (!dragStart) return;

    function handleMouseMove(event) {
      setDragEnd(getRelativePoint(canvasRef.current, event));
    }

    function cancelDrag() {
      setDragStart(null);
      setDragEnd(null);
    }

    function handleMouseUp(event) {
      const canvas = canvasRef.current;
      const rect = canvas.getBoundingClientRect();
      const isInside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;

      if (!isInside) {
        cancelDrag();
        return;
      }

      const box = getDragBox(dragStart, getRelativePoint(canvas, event));
      cancelDrag();

      if (box.width <= MIN_DRAG_SIZE || box.height <= MIN_DRAG_SIZE) return;

      const newArea = createManualArea(box, `manual-${manualIdRef.current++}`, defaultLevel);
      activeTriggerRef.current = null;
      onAreasChange([...areas, newArea]);
      setOpenAreaId(newArea.id);
    }

    function handleKeyDown(event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      cancelDrag();
    }

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [dragStart, areas, onAreasChange, defaultLevel]);

  function closePopover(restoreFocus = false) {
    if (restoreFocus && activeTriggerRef.current) {
      pendingFocusRef.current = activeTriggerRef.current;
    }
    setOpenAreaId(null);
  }

  function selectLevel(level) {
    if (!openArea) return;
    if (openArea.level !== level || openArea.blurred === false) {
      onAreasChange(areas.map((area) => (
        area.id === openArea.id ? { ...area, level, blurred: true } : area
      )));
    }
    closePopover(true);
  }

  function removeArea() {
    if (!openArea) return;
    onAreasChange(areas.map((area) => (
      area.id === openArea.id ? { ...area, blurred: false } : area
    )));
    closePopover(true);
  }

  function closePreview() {
    activePreviewRef.current = null;
    setIsPreviewOpen(false);
    setPreviewUrl(null);
    setPreviewBlob(null);
    setExportError(false);
  }

  async function handlePreview() {
    if (exportOperationRef.current !== null) return;
    const operationId = nextExportIdRef.current++;
    exportOperationRef.current = operationId;
    activePreviewRef.current = operationId;
    setIsExporting(true);
    setExportError(false);
    setIsPreviewOpen(true);

    try {
      const blob = await createExportBlob(imgRef.current, areas);
      if (activePreviewRef.current !== operationId) return;
      const url = URL.createObjectURL(blob);
      setPreviewBlob(blob);
      setPreviewUrl(url);
    } catch {
      if (activePreviewRef.current === operationId) setExportError(true);
    } finally {
      if (exportOperationRef.current === operationId) {
        exportOperationRef.current = null;
        setIsExporting(false);
      }
    }
  }

  async function handleDownload() {
    if (exportOperationRef.current !== null) return;
    const operationId = nextExportIdRef.current++;
    exportOperationRef.current = operationId;
    setIsExporting(true);
    setExportError(false);
    try {
      await downloadCanvas(imgRef.current, areas);
    } catch {
      setExportError(true);
    } finally {
      if (exportOperationRef.current === operationId) {
        exportOperationRef.current = null;
        setIsExporting(false);
      }
    }
  }

  function handlePreviewDownload() {
    try {
      downloadBlob(previewBlob);
    } catch {
      setExportError(true);
    }
  }

  return (
    <div className="preview">
      <img ref={imgRef} src={imageUrl} alt="" onLoad={redraw} hidden />

      <div ref={canvasWrapRef} className="canvas-wrap">
        <canvas
          ref={canvasRef}
          onMouseDown={(event) => {
            event.preventDefault();
            const start = getRelativePoint(canvasRef.current, event);
            setDragStart(start);
            setDragEnd(start);
          }}
        />

        {dragStart && dragEnd && (
          <div
            className="drag-selection"
            style={{
              left: `${dragBox.x * 100}%`,
              top: `${dragBox.y * 100}%`,
              width: `${dragBox.width * 100}%`,
              height: `${dragBox.height * 100}%`,
            }}
          />
        )}

        {areas.map((area, index) => (
          <button
            key={area.id}
            className={`box${area.suggested ? " is-suggested" : ""}${area.blurred === false ? " is-marked" : ""}${openAreaId === area.id ? " is-selected" : ""}`}
            style={{
              left: `${area.box.x * 100}%`,
              top: `${area.box.y * 100}%`,
              width: `${area.box.width * 100}%`,
              height: `${area.box.height * 100}%`,
            }}
            type="button"
            aria-label={(area.blurred === false ? t.areaNotBlurred : t.areaBlurred)
              .replace("{type}", areaName(area, language))
              .replace("{level}", t.blurLevels[area.level] ?? t.blurLevels[BLUR_LEVELS.SOLID])}
            aria-controls="blur-popover"
            aria-expanded={openAreaId === area.id}
            onClick={(event) => {
              activeTriggerRef.current = event.currentTarget;
              setOpenAreaId(area.id);
            }}
          >
            {area.source === "auto" && (
              <span className={boxTagClass(area.box)} style={{ "--i": index }}>
                {area.suggested ? t.possibleScreen : typeLabel(historyText(language), area.findingType)}
                {Number.isFinite(area.confidence) && <>{" "}<bdi>{Math.round(area.confidence * 100)}%</bdi></>}
              </span>
            )}
          </button>
        ))}

        {openArea && (
          <BlurPopover
            area={openArea}
            containerRef={canvasWrapRef}
            onSelect={selectLevel}
            onRemove={removeArea}
            onClose={closePopover}
          />
        )}
      </div>

      <p className="hint">
        {areas.length
          ? t.hintWithAreas
          : t.hintNoAreas}
      </p>

      <div className="actions">
        <button type="button" className="secondary" onClick={onUndo} disabled={!canUndo}>
          {t.undo}
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            activeTriggerRef.current = null;
            closePopover();
            onClearAll();
          }}
          disabled={!areas.length}
        >
          {t.clearAll}
        </button>
        <button type="button" className="primary" onClick={handleDownload} disabled={isExporting}>
          {t.downloadSafePhoto}
        </button>
        <button
          ref={previewButtonRef}
          type="button"
          className="secondary"
          onClick={handlePreview}
          disabled={isExporting}
        >
          {t.preview}
        </button>
      </div>
      {exportError && !isPreviewOpen && <p className="export-error" role="alert">{t.previewError}</p>}

      <dialog
        ref={previewDialogRef}
        className="image-preview-dialog"
        aria-labelledby="image-preview-title"
        onClose={() => {
          if (isPreviewOpen) closePreview();
          previewButtonRef.current?.focus();
        }}
        aria-modal="true"
      >
        <h2 id="image-preview-title">{t.previewTitle}</h2>
        {isExporting && (
          <p className="preview-loading" role="status" aria-live="polite">{t.preparingPreview}</p>
        )}
        {exportError && <p className="export-error" role="alert">{t.previewError}</p>}
        {previewUrl && <img className="exported-image" src={previewUrl} alt={t.previewImageAlt} />}
        <div className="actions">
          <button
            type="button"
            className="primary"
            onClick={handlePreviewDownload}
            disabled={!previewBlob || isExporting}
          >
            {t.downloadSafePhoto}
          </button>
          <button type="button" className="secondary" onClick={closePreview}>
            {t.backToEditing}
          </button>
        </div>
      </dialog>
    </div>
  );
}