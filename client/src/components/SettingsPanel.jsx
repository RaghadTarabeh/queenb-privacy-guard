import { useLayoutEffect, useRef, useState } from "react";
import { useLanguage } from "../context/LanguageContext.jsx";
import { BLUR_LEVEL_OPTIONS } from "../utils/blur.js";
import { DEFAULT_SETTINGS, TYPE_GROUPS } from "../utils/settings.js";
import { uiTranslations } from "../utils/uiTranslations.js";
import "./SettingsPanel.css";

const LEVEL_KEYS = ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "Home", "End"];
const GROUP_TRANSLATION_KEYS = {
  "contact-details": "contactDetails",
  location: "location",
  "ids-documents": "idsDocuments",
  "faces-people": "facesPeople",
  codes: "codes",
  school: "school",
  vehicle: "vehicle",
  screens: "screens",
};

function getNextLevelIndex(currentIndex, key, length) {
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  const delta = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
  return (currentIndex + delta + length) % length;
}

function copySettings(settings) {
  return { ...settings, skipTypes: [...settings.skipTypes] };
}

export default function SettingsPanel({ settings, isOpen, onSave, onClose, triggerRef }) {
  const { language } = useLanguage();
  const t = uiTranslations[language];
  const panelRef = useRef(null);
  const wasOpenRef = useRef(false);
  const savingRef = useRef(false);
  const [draft, setDraft] = useState(() => copySettings(settings));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!isOpen) {
      if (wasOpenRef.current) triggerRef.current?.focus();
      wasOpenRef.current = false;
      return undefined;
    }

    wasOpenRef.current = true;
    setDraft(copySettings(settings));
    setSaveError(false);
    panel?.querySelector("button, input")?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!savingRef.current) onClose();
        return;
      }

      if (panel && panel.contains(event.target) && LEVEL_KEYS.includes(event.key) &&
          event.target.getAttribute("role") === "radio") {
        const radios = [...panel.querySelectorAll('[role="radio"]')];
        const currentIndex = radios.indexOf(event.target);
        const nextIndex = getNextLevelIndex(currentIndex, event.key, radios.length);
        event.preventDefault();
        radios[nextIndex].focus();
        radios[nextIndex].click();
        return;
      }

      if (event.key !== "Tab" || !panel) return;
      const focusable = [...panel.querySelectorAll("button:not([disabled]), input:not([disabled])")]
        .filter((element) => element.tabIndex >= 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, settings, triggerRef]);

  async function saveDraft() {
    savingRef.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      await onSave(copySettings(draft));
    } catch {
      setSaveError(true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function closeIfNotSaving() {
    if (!savingRef.current) onClose();
  }

  function toggleGroup(group, enabled) {
    const skipTypes = new Set(draft.skipTypes);
    for (const type of group.types) {
      if (enabled) skipTypes.delete(type);
      else skipTypes.add(type);
    }
    setDraft({ ...draft, skipTypes: [...skipTypes] });
  }

  return (
    <>
      <button
        className={`settings-overlay${isOpen ? " is-open" : ""}`}
        type="button"
        aria-label={t.closeSettings}
        aria-hidden="true"
        tabIndex={-1}
        onClick={closeIfNotSaving}
      />
      <section
        ref={panelRef}
        id="settings-panel"
        className={`settings-panel${isOpen ? " is-open" : ""}`}
        role="dialog"
        aria-label={t.settings}
        aria-modal="true"
        aria-hidden={!isOpen}
        inert={!isOpen ? "" : undefined}
      >
        <div className="settings-panel-heading">
          <h2>{t.settings}</h2>
          <button
            className="settings-close"
            type="button"
            aria-label={t.closeSettings}
            disabled={saving}
            onClick={closeIfNotSaving}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className="settings-panel-body">
          <fieldset className="settings-level" disabled={saving}>
            <legend>{t.defaultBlurLevel}</legend>
            <div className="blur-popover-options" role="radiogroup" aria-label={t.defaultBlurLevel}>
              {BLUR_LEVEL_OPTIONS.map(({ id }) => {
                const checked = draft.defaultLevel === id;
                return (
                  <button
                    key={id}
                    className="blur-popover-option"
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    tabIndex={checked ? 0 : -1}
                    onClick={() => setDraft({ ...draft, defaultLevel: id })}
                  >
                    {t.blurLevels[id]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="settings-groups" disabled={saving}>
            <legend>{t.hideAutomatically}</legend>
            {TYPE_GROUPS.map((group) => {
              const enabled = !group.types.every((type) => draft.skipTypes.includes(type));
              return (
                <label className="settings-toggle" key={group.id}>
                  <span>{t.groups[GROUP_TRANSLATION_KEYS[group.id]]}</span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={enabled}
                    aria-checked={enabled}
                    onChange={(event) => toggleGroup(group, event.target.checked)}
                  />
                </label>
              );
            })}
          </fieldset>

          <button
            className="settings-reset"
            type="button"
            disabled={saving}
            onClick={() => setDraft(copySettings(DEFAULT_SETTINGS))}
          >
            {t.resetToDefaults}
          </button>
          {saveError && <p className="settings-save-error" role="alert">{t.settingsSaveError}</p>}
        </div>

        <div className="settings-panel-footer">
          <button className="primary" type="button" disabled={saving} onClick={saveDraft}>
            {t.save}
          </button>
          <button className="secondary" type="button" disabled={saving} onClick={closeIfNotSaving}>
            {t.cancel}
          </button>
        </div>
      </section>
    </>
  );
}
