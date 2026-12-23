import "./ScanPreview.css";

// Shows the chosen photo while the server checks it. The moving line is only decoration:
// the "Checking your photo" text next to it is what screen readers announce.
export default function ScanPreview({ imageUrl }) {
  if (!imageUrl) return null;
  return (
    <div className="scan-preview" aria-hidden="true">
      <img src={imageUrl} alt="" />
      <span className="scan-beam" />
    </div>
  );
}
