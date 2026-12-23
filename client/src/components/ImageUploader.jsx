import { useLanguage } from "../context/LanguageContext.jsx";
import { appText } from "../utils/appTranslations.js";

export default function ImageUploader({
  onSelect,
  disabled,
  visionAvailable = false,
  allowExternalAI = false,
  onAllowExternalAIChange,
}) {
  const { language } = useLanguage();
  const text = appText(language);

  function handleChange(e) {
    const file = e.target.files[0];
    if (file) onSelect(file);
    e.target.value = ""; // allow choosing the same file again
  }

  return (
    <div className="uploader-wrap">
      <label className={`uploader ${disabled ? "disabled" : ""}`}>
        <input type="file" accept="image/*" onChange={handleChange} disabled={disabled} />
        <span className="uploader-icon">
          <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 7h3l2-2h6l2 2h3v12H4zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" />
          </svg>
        </span>
        <span>{text.choosePhoto}</span>
        <small>{text.uploadPrivacy}</small>
      </label>

      {/* Shown only when the server has the online check turned on.
          Starts unticked: the photo leaves our server only if the user chooses it. */}
      {visionAvailable && (
        <label className={`ai-consent ${disabled ? "disabled" : ""}`}>
          <input
            type="checkbox"
            checked={allowExternalAI}
            disabled={disabled}
            onChange={(e) => onAllowExternalAIChange?.(e.target.checked)}
          />
          <span>
            <strong>{text.onlineCheck}</strong>
            <small>{text.onlineConsent}</small>
          </span>
        </label>
      )}
    </div>
  );
}
