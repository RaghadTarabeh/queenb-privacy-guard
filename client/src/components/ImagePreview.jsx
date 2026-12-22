import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../context/LanguageContext.jsx";
import { BLUR_LEVELS, drawWithBlur, downloadCanvas } from "../utils/blur.js";
import { uiTranslations } from "../utils/uiTranslations.js";
import { drawWithBlur, downloadCanvas } from "../utils/blur.js";
import BlurPopover from "./BlurPopover.jsx";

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

function createManualArea(box, id, level) {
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

export default function ImagePreview({
  imageUrl,
  areas,
  onAreasChange,
  onUndo,
  onClearAll,
  canUndo,
  defaultLevel,
}) {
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

    const newArea = createManualArea(box, `manual-${manualIdRef.current++}`, defaultLevel);
    activeTriggerRef.current = null;
    onAreasChange([...areas, newArea]);
    setOpenAreaId(newArea.id);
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
    onAreasChange(areas.filter((area) => area.id !== openArea.id));
    activeTriggerRef.current = null;
    setOpenAreaId(null);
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

        {areas.map((area) => (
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
            aria-label={`${area.type}: ${area.blurred === false ? "marked but not blurred" : `${area.level} blur`}. Click to change.`}
            aria-controls="blur-popover"
            aria-expanded={openAreaId === area.id}
            onClick={(event) => {
              activeTriggerRef.current = event.currentTarget;
              setOpenAreaId(area.id);
            }}
          />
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

      <p className="hint">{t.hint}</p>

      <div className="actions">
        <button type="button" onClick={onUndo} disabled={!canUndo}>
          {t.undo}
        </button>
        <button type="button" className="primary" onClick={() => downloadCanvas(canvasRef.current)}>
          {t.downloadSafePhoto}
      <p className="hint">
        {areas.length
          ? "Click a frame to choose its blur level. Drag on the photo to add an area."
          : "No areas are hidden. Drag on the photo to add one."}
      </p>

      <div className="actions">
        <button type="button" className="secondary" onClick={onUndo} disabled={!canUndo}>
          Undo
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
          Clear all
        </button>
        <button type="button" className="primary" onClick={() => downloadCanvas(imgRef.current, areas)}>
          Download safe photo
        </button>
      </div>
    </div>
  );
}