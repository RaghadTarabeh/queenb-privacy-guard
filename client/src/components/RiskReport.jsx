import { memo } from "react";
import styles from "./RiskReport.module.css";

const levels = new Map([
  ["high", "High"], ["medium", "Medium"], ["low", "Low"], ["safe", "No risks detected"],
]);

// Never interpolate OCR, barcode content, coordinates or model output into the UI.
const previews = new Map([
  ["phone", "•••-•••-••••"], ["email", "•••@•••.•••"],
  ["id_number", "•••••••••"], ["credit_card", "•••• •••• •••• ••••"],
  ["social_handle", "@••••"], ["address", "Address hidden"],
  ["school", "School details hidden"], ["license_plate", "Plate number hidden"],
  ["gps", "Coordinates hidden"], ["device", "Device details hidden"],
  ["street_sign", "Street name hidden"], ["house_number", "Number hidden"],
  ["boarding_pass", "Travel details hidden"], ["qr_code", "Code contents hidden"],
  ["barcode", "Code contents hidden"], ["package_label", "Shipping details hidden"],
]);

const paths = {
  scan: "M9 3H4v5m11-5h5v5M4 16v5h5m11-5v5h-5M4 12h16",
  location: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  person: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  card: "M2 5h20v14H2zM2 10h20M6 15h4",
  code: "M4 5v14M8 5v14M11 5v14M16 5v14M20 5v14",
  phone: "M6 2h12v20H6zM11 18h2",
  file: "M5 3h10l4 4v14H5zM9 11h6M9 15h6",
  alert: "M12 3 2 21h20L12 3ZM12 10v4m0 3v.2",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.3",
  check: "M4 12l5 5L20 6",
};

function iconFor(type) {
  switch (type) {
    case "gps": case "street_sign": case "address": case "house_number":
    case "landmark": case "school": return "location";
    case "face": case "person": case "social_handle": return "person";
    case "email": return "mail";
    case "phone": case "device": return "phone";
    case "barcode": case "qr_code": case "boarding_pass": return "code";
    case "credit_card": case "id_card": case "id_number": return "card";
    default: return "file";
  }
}

function Icon({ name }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
    <path d={paths[name]} />
  </svg>;
}

function RiskBadge({ level, overall = false }) {
  const known = levels.has(level) && (overall || level !== "safe");
  const label = known ? levels.get(level) : "Unrated";
  const icon = !known || level === "low" ? "info" : level === "safe" ? "check" : "alert";
  return <span className={styles.badge} data-level={known ? level : undefined}>
    <Icon name={icon} />{label}{overall && known && level !== "safe" && " risk"}
  </span>;
}

export function ScanStatus({ loading, error }) {
  if (error) return <p className={styles.failure} role="alert">{error}</p>;
  if (!loading) return null;
  return <div role="status" className={styles.loading}>
    <span aria-hidden="true" className={styles.spinner} />
    <div><strong>Checking your photo…</strong><p>Looking for sensitive information.</p></div>
  </div>;
}

// The current API appends this notice to a tip or returns it as a standalone finding.
const coverageNotice = "Some checks for faces or people were unavailable. Review the photo before sharing.";
const isWarning = f => f.type === "other" && f.label === "Incomplete scan" && !f.box;
const priority = ["high", "medium", "low"];
function rank(f) {
  const index = priority.indexOf(f.severity);
  return index < 0 ? priority.length : index;
}

function FindingCard({ finding }) {
  const { type, label, severity, tip, demo, source } = finding;
  const advice = typeof tip === "string" ? tip.replace(coverageNotice, "").trim() : "";
  const preview = previews.get(type);
  return <li className={styles.row}>
    <span className={styles.icon}><Icon name={iconFor(type)} /></span>
    <div className={styles.details}>
      <div className={styles.line}>
        <h3><bdi>{typeof label === "string" && label.trim() || "Potentially sensitive information"}</bdi></h3>
        <RiskBadge level={severity} />
      </div>
      {(preview || demo || source === "metadata") && <p className={styles.preview}>
        {demo && <strong>Demo · </strong>}
        {source === "metadata" && "File metadata"}
        {source === "metadata" && preview && " · "}
        {preview && <bdi dir="ltr">{preview}</bdi>}
      </p>}
      {advice && <p><bdi>{advice}</bdi></p>}
    </div>
  </li>;
}

export default memo(function RiskReport({ report }) {
  const { findings, riskLevel, metadata } = report;
  const coverage = metadata?.peopleDetection;
  const incomplete = (coverage != null && (coverage.face !== "ok" || coverage.person !== "ok")) ||
    findings.some(f => isWarning(f) || (typeof f.tip === "string" && f.tip.includes(coverageNotice)));
  const demo = findings.some(f => f.demo);
  // Sort only this view. The preview still receives the original regions in detection order.
  const rows = findings.map((finding, index) => ({ finding, index }))
    .filter(({ finding }) => !isWarning(finding))
    .sort((a, b) => rank(a.finding) - rank(b.finding));
  const count = rows.length;
  const showSafe = !incomplete && !demo && !count && riskLevel === "safe";
  return <section className={styles.report} aria-label="Privacy scan results">
    <div className={styles.summary} role="status" aria-atomic="true">
      <div className={styles.line}>
        <h2><Icon name="scan" />Privacy scan results</h2>
        {(riskLevel !== "safe" || showSafe) && <RiskBadge level={riskLevel} overall />}
      </div>
      {count > 0 && <p><bdi>{count}{count === 1 ? " finding to review" : " findings to review"}</bdi></p>}
      {!count && !showSafe && !incomplete && <p>No findings to show.</p>}
      {demo && <p className={styles.notice}>Demo results include examples that may not match your photo.</p>}
      {incomplete && <p className={styles.notice}>Incomplete scan. Some face or person checks were unavailable. Review your photo carefully before sharing.</p>}
      {!count && !incomplete && <p>Automated checks can miss details. Review your photo before sharing.</p>}
    </div>
    {count > 0 && <ul>{rows.map(({ finding, index }) =>
      <FindingCard key={index} finding={finding} />)}</ul>}
  </section>;
});
