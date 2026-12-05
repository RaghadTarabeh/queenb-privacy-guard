import { useEffect, useRef, useState } from "react";
import { drawWithBlur, downloadCanvas } from "../utils/blur.js";

// Shows the photo, marks the sensitive areas, lets the user blur them,
// draw extra areas by dragging, and download a safe copy.
export default function ImagePreview({ imageUrl, findings }) {
  const imgRef = useRef(null);
  const canvasRef = useRef(null);
  const [blurred, setBlurred] = useState([]);   // indexes of findings to blur
  const [manualBoxes, setManualBoxes] = useState([]);
  const [dragStart, setDragStart] = useState(null);

  const boxedFindings = findings.filter((f) => f.box);

  // By default, blur every high/medium finding
  useEffect(() => {
    setBlurred(boxedFindings.map((f, i) => (f.severity !== "low" ? i : null)).filter((i) => i !== null));
    setManualBoxes([]);
  }, [findings]);

  function redraw() {
    const img = imgRef.current;
    if (!img || !img.complete) return;
    const boxes = [...blurred.map((i) => boxedFindings[i].box), ...manualBoxes];
    drawWithBlur(canvasRef.current, img, boxes);
  }

  useEffect(redraw, [blurred, manualBoxes, imageUrl]);

  function toggle(i) {
    setBlurred((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));
  }

  function relativePoint(e) {
    const r = canvasRef.current.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  }

  function handleMouseUp(e) {
    if (!dragStart) return;
    const end = relativePoint(e);
    const box = {
      x: Math.min(dragStart.x, end.x),
      y: Math.min(dragStart.y, end.y),
      width: Math.abs(end.x - dragStart.x),
      height: Math.abs(end.y - dragStart.y),
    };
    setDragStart(null);
    if (box.width > 0.01 && box.height > 0.01) setManualBoxes((prev) => [...prev, box]);
  }

  return (
    <div className="preview">
      <img ref={imgRef} src={imageUrl} alt="" onLoad={redraw} hidden />

      <div className="canvas-wrap">
        <canvas
          ref={canvasRef}
          onMouseDown={(e) => setDragStart(relativePoint(e))}
          onMouseUp={handleMouseUp}
        />
        {/* Clickable frames on top of each sensitive area */}
        {boxedFindings.map((f, i) => (
          <button
            key={i}
            className={`box box-${f.severity} ${blurred.includes(i) ? "is-blurred" : ""}`}
            style={{
              left: `${f.box.x * 100}%`,
              top: `${f.box.y * 100}%`,
              width: `${f.box.width * 100}%`,
              height: `${f.box.height * 100}%`,
            }}
            title={blurred.includes(i) ? "Click to show" : "Click to blur"}
            onClick={() => toggle(i)}
          />
        ))}
      </div>
      <p className="hint">Click a frame to blur / unblur it. Drag on the photo to blur anything else.</p>

      <div className="actions">
        <button onClick={() => setManualBoxes((p) => p.slice(0, -1))} disabled={!manualBoxes.length}>
          Undo
        </button>
        <button className="primary" onClick={() => downloadCanvas(canvasRef.current)}>
          Download safe photo
        </button>
      </div>
    </div>
  );
}
