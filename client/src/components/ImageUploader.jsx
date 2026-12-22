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
        <input type="file" accept="image/*" onChange={handleChange} disabled={disabled} />
        <span className="uploader-icon">📷</span>
        <span>Choose a photo to check</span>
        <small>Our server checks your photo in memory. It may save a summary without the photo.</small>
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
              Send only the next photo to OpenAI to check for things like IDs and tickets. OpenAI may keep a copy.
            </small>
          </span>
        </label>
      )}
    </div>
  );
}
