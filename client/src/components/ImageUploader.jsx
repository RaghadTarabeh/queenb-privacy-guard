export default function ImageUploader({
  onSelect,
  disabled,
  visionAvailable = false,
  allowExternalAI = false,
  onAllowExternalAIChange,
}) {
  function handleChange(e) {
    const file = e.target.files[0];
    if (file) onSelect(file);
    e.target.value = ""; // allow choosing the same file again
  }

  return (
    <div className="uploader-wrap">
      <label className={`uploader ${disabled ? "disabled" : ""}`}>
        <input type="file" accept="image/*" onChange={handleChange} disabled={disabled} hidden />
        <span className="uploader-icon">📷</span>
        <span>Choose a photo to check</span>
        <small>We never save your photo</small>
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
            <strong>Deeper check with online AI</strong>
            <small>
              Also finds passports, ID cards, tickets and more. Your photo is sent to OpenAI,
              which may keep it for up to 30 days for safety checks.
            </small>
          </span>
        </label>
      )}
    </div>
  );
}
