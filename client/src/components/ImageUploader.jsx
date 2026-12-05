export default function ImageUploader({ onSelect, disabled }) {
  function handleChange(e) {
    const file = e.target.files[0];
    if (file) onSelect(file);
    e.target.value = ""; // allow choosing the same file again
  }

  return (
    <label className={`uploader ${disabled ? "disabled" : ""}`}>
      <input type="file" accept="image/*" onChange={handleChange} disabled={disabled} hidden />
      <span className="uploader-icon">📷</span>
      <span>Choose a photo to check</span>
      <small>Your photo is not saved anywhere</small>
    </label>
  );
}
