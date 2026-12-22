import { memo } from "react";
import styles from "./RiskReport.module.css";

const levels = new Map([
  ["high", "High"], ["medium", "Medium"], ["low", "Low"],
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
  const known = levels.has(level);
  const label = known ? levels.get(level) : "Unrated";
  const icon = !known || level === "low" ? "info" : "alert";
  return <span className={styles.badge} data-level={known ? level : undefined}>
    <Icon name={icon} />{label}{overall && known && " risk"}
  </span>;
}

export function ScanStatus({ loading, error }) {
  if (error) return <p className={styles.failure} role="alert">{error}</p>;
  if (!loading) return null;
  return <div className={styles.loading}>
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

function adviceFor(finding) {
  return typeof finding.tip === "string" ? finding.tip.replace(coverageNotice, "").trim() : "";
}

// Only group faces with matching presentation. The API omits repeated advice.
function groupFaces(rows) {
  const groups = [];
  for (const row of rows) {
    const f = row.finding;
    const advice = adviceFor(f);
    const match = f.type === "face" && groups.find(g =>
      g.finding.type === f.type && g.finding.label === f.label &&
      g.finding.severity === f.severity && g.finding.source === f.source &&
      g.finding.demo === f.demo && (!advice || g.advice === advice));
    if (match) match.quantity++;
    else groups.push({ ...row, quantity: 1, advice });
  }
  return groups;
}

function FindingCard({ finding, quantity, advice }) {
  const { type, label, severity, demo, source } = finding;
  const preview = previews.get(type);
  return <li className={styles.row}>
    <span className={styles.icon}><Icon name={iconFor(type)} /></span>
    <div className={styles.details}>
      <div className={styles.line}>
        <h3><bdi>{typeof label === "string" && label.trim() || "Potentially sensitive information"}</bdi>
          {quantity > 1 && <bdi className={styles.quantity}> × {quantity}</bdi>}
        </h3>
        <RiskBadge level={severity} />
      </div>
      {(preview || demo || source === "metadata") && <p className={styles.preview}>
        {demo && <strong>Demo{(source === "metadata" || preview) && " · "}</strong>}
        {source === "metadata" && "File metadata"}
        {source === "metadata" && preview && " · "}
        {preview && <bdi dir="ltr">{preview}</bdi>}
      </p>}
      {advice && <p><bdi>{advice}</bdi></p>}
    </div>
  </li>;
}

export default memo(function RiskReport({ report, loading = false }) {
  const { findings = [], riskLevel, metadata } = report ?? {};
  const coverage = metadata?.peopleDetection;
  const peopleIncomplete = (coverage != null && (coverage.face !== "ok" || coverage.person !== "ok")) ||
    // The people warning always carries this notice. An online-check warning
    // uses the same hidden label, so the label alone says nothing about people.
    findings.some(f => typeof f.tip === "string" && f.tip.includes(coverageNotice));
  const vision = metadata?.coverage?.vision;
  // An older server may omit coverage. Never confirm a requested check by default.
  const visionIncomplete = (report?.visionRequested === true || vision != null) && vision !== "ok";
  const incomplete = peopleIncomplete || visionIncomplete;
  const demo = findings.some(f => f.demo);
  let warning = "We couldn’t finish checking for faces or people. Check who’s visible before you share.";
  if (visionIncomplete) {
    const online = vision === "skipped" ? "The online AI check wasn’t available."
      : vision === "failed" ? "The online AI check didn’t finish."
      : "We couldn’t confirm that the online AI check finished.";
    const local = peopleIncomplete ? " Some checks for faces or people also didn’t finish."
      : coverage && !demo ? " Local checks ran." : "";
    warning = online + local + " Review your photo carefully before sharing.";
  }
  // Sort only this view. The preview still receives the original regions in detection order.
  const rows = findings.map((finding, index) => ({ finding, index }))
    .filter(({ finding }) => !isWarning(finding))
    .sort((a, b) => rank(a.finding) - rank(b.finding));
  const count = rows.length;
  const showSafe = !incomplete && !demo && !count && riskLevel === "safe";
  // A standalone coverage warning is scored low by the server, even with zero detections.
  const warningOnly = incomplete && !count;
  return <div className={report ? styles.report : undefined}>
    <div role="status" aria-atomic="true">
      <ScanStatus loading={loading} />
      {report && <div className={styles.summary} data-partial={incomplete} data-empty={!count}>
        <div className={styles.line}>
          <h2><Icon name={incomplete ? "alert" : "scan"} />{incomplete ? "Scan incomplete" : "Privacy scan results"}</h2>
          {riskLevel !== "safe" && !warningOnly && <RiskBadge level={riskLevel} overall />}
        </div>
        {incomplete && <p className={styles.warning}><bdi>{warning}</bdi></p>}
        {showSafe && <p className={styles.clear}><Icon name="check" />No sensitive information detected.</p>}
        {count > 0 && <p><bdi>{count}{count === 1 ? " finding to review" : " findings to review"}</bdi></p>}
        {!count && !showSafe && !incomplete && <p>No findings to show.</p>}
        {demo && <p className={styles.notice}>Demo results include examples that may not match your photo.</p>}
        {!count && !incomplete && <p>Automated checks can miss details. Review your photo before sharing.</p>}
      </div>}
    </div>
    {count > 0 && <ul>{groupFaces(rows).map(({ index, ...group }) =>
      <FindingCard key={index} {...group} />)}</ul>}
  </div>;
});
