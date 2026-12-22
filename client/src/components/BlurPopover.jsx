import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLanguage } from "../context/LanguageContext.jsx";
import { BLUR_LEVEL_OPTIONS } from "../utils/blur.js";
import { uiTranslations } from "../utils/uiTranslations.js";
import "./BlurPopover.css";

const NAV_KEYS = ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "Home", "End"];
const EDGE_MARGIN = 8;

function getNextLevelIndex(currentIndex, key, direction) {
  const len = BLUR_LEVEL_OPTIONS.length;
  if (key === "Home") return 0;
  if (key === "End") return len - 1;
  const horizontalDelta = direction === "rtl"
    ? (key === "ArrowLeft" ? 1 : -1)
    : (key === "ArrowLeft" ? -1 : 1);
  const delta = key === "ArrowUp" ? -1 : key === "ArrowDown" ? 1 : horizontalDelta;
  return (currentIndex + delta + len) % len;
}

function getPopoverPosition(container, popover, box) {
  const { width, height } = container.getBoundingClientRect();
  const popW = popover.offsetWidth;
  const popH = popover.offsetHeight;

  const centerX = (box.x + box.width / 2) * width;
  const left = Math.max(EDGE_MARGIN, Math.min(centerX - popW / 2, width - popW - EDGE_MARGIN));

  const below = (box.y + box.height) * height + EDGE_MARGIN;
  const above = box.y * height - popH - EDGE_MARGIN;
  const placeAbove = below + popH > height - EDGE_MARGIN && above >= EDGE_MARGIN;
  const top = placeAbove
    ? above
    : Math.max(EDGE_MARGIN, Math.min(below, height - popH - EDGE_MARGIN));

  return { left: (left / width) * 100, top: (top / height) * 100 };
}

export default function BlurPopover({ area, containerRef, onSelect, onRemove, onClose }) {
  const { language, direction } = useLanguage();
  const t = uiTranslations[language];
  const popoverRef = useRef(null);
  const [position, setPosition] = useState(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const popover = popoverRef.current;
    if (!container || !popover) return;

    const updatePosition = () => setPosition(getPopoverPosition(container, popover, area.box));
    updatePosition();
    window.addEventListener("resize", updatePosition);
    return () => window.removeEventListener("resize", updatePosition);
  }, [area.box, containerRef]);

  useEffect(() => {
    function handlePointerDown(event) {
      if (!popoverRef.current?.contains(event.target)) onClose(false);
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose(true);
        return;
      }

      if (!popoverRef.current?.contains(event.target) || !NAV_KEYS.includes(event.key)) return;
      const currentIndex = BLUR_LEVEL_OPTIONS.findIndex(({ id }) => id === area.level);
      const nextIndex = getNextLevelIndex(currentIndex, event.key, direction);
      event.preventDefault();
      onSelect(BLUR_LEVEL_OPTIONS[nextIndex].id);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [area.level, direction, onClose, onSelect]);

  useEffect(() => {
    popoverRef.current?.querySelector('[aria-checked="true"]')?.focus();
  }, []);

  return (
    <div
      ref={popoverRef}
      id="blur-popover"
      className="blur-popover"
      style={position ? { left: `${position.left}%`, top: `${position.top}%`, transform: "none" } : undefined}
      role="dialog"
      aria-label={t.blurOptions}
    >
      <div className="blur-popover-options" role="radiogroup" aria-label={t.blurLevel}>
        {BLUR_LEVEL_OPTIONS.map(({ id: level }) => {
          const checked = area.level === level;
          return (
            <button
              key={level}
              className="blur-popover-option"
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              onClick={() => onSelect(level)}
            >
              {t.blurLevels[level]}
            </button>
          );
        })}
      </div>

      <button className="blur-popover-remove" type="button" onClick={onRemove}>
        <span aria-hidden="true">🗑</span>
        {t.dontBlur}
      </button>
    </div>
  );
}