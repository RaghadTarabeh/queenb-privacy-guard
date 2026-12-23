import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../context/LanguageContext.jsx";
import { BLUR_LEVELS, drawWithBlur, downloadCanvas } from "../utils/blur.js";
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
  const activeTriggerRef = useRef(null);
  const pendingFocusRef = useRef(null);
  const manualIdRef = useRef(0);

  const [dragStart, setDragStart] = useState(null);
  const [dragEnd, setDragEnd] = useState(null);
  const [openAreaId, setOpenAreaId] = useState(null);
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
            className={`box${area.blurred === false ? " is-marked" : ""}${openAreaId === area.id ? " is-selected" : ""}`}
            style={{
              left: `${area.box.x * 100}%`,
              top: `${area.box.y * 100}%`,
              width: `${area.box.width * 100}%`,
              height: `${area.box.height * 100}%`,
            }}
            type="button"
            aria-label={(area.blurred === false ? t.areaNotBlurred : t.areaBlurred)
              .replace("{type}", area.type)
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
                {typeLabel(historyText(language), area.findingType)}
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
        <button type="button" className="primary" onClick={() => downloadCanvas(imgRef.current, areas)}>
          {t.downloadSafePhoto}
        </button>
      </div>
    </div>
  );
}