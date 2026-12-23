import { memo } from "react";
import { useLanguage } from "../context/LanguageContext.jsx";
import { appText, errorText, findingAdvice, findingLabel } from "../utils/appTranslations.js";
import { countText } from "../utils/historyTranslations.js";
import styles from "./RiskReport.module.css";

const levels = new Set(["high", "medium", "low"]);

// Never interpolate OCR, barcode content, coordinates or model output into the UI.
// Types without a mask here use the words in appTranslations.js ("Address hidden").
const masks = new Map([
  ["phone", "•••-•••-••••"], ["email", "•••@•••.•••"],
  ["id_number", "•••••••••"], ["credit_card", "•••• •••• •••• ••••"],
  ["social_handle", "@••••"],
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
  const text = appText(useLanguage().language);
  const label = known ? (overall ? text.overall : text.levels)[level] : text.unrated;
  const icon = !known || level === "low" ? "info" : "alert";
  return <span className={styles.badge} data-level={known ? level : undefined}>
    <Icon name={icon} />{label}
  </span>;
}

export function ScanStatus({ loading, error }) {
  const { language } = useLanguage();
  const text = appText(language);
  if (error) return <p className={styles.failure} role="alert">{errorText(language, error)}</p>;
  if (!loading) return null;
  return <div className={styles.loading}>
    <span aria-hidden="true" className={styles.spinner} />
    <div><strong>{text.checking}</strong><p>{text.lookingFor}</p></div>
  </div>;
}

// The current API appends this notice to a tip or returns it as a standalone finding.
const coverageNotice = "Some checks for faces or people were unavailable. Review the photo before sharing.";
export const isIncompleteWarning = f => f.type === "other" && f.label === "Incomplete scan" && !f.box;
export function incompleteCoverage(report) {
  const findings = report?.findings ?? [];
  const metadata = report?.metadata;
  const coverage = metadata?.peopleDetection;
  const peopleIncomplete = (coverage != null && (coverage.face !== "ok" || coverage.person !== "ok")) ||
    findings.some(f => typeof f.tip === "string" && f.tip.includes(coverageNotice));
  const vision = metadata?.coverage?.vision;
  const visionIncomplete = (report?.visionRequested === true || vision != null) && vision !== "ok";
  return { coverage, peopleIncomplete, vision, visionIncomplete };
}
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
  const { type, severity, demo, source } = finding;
  const { language } = useLanguage();
  const text = appText(language);
  const mask = masks.get(type);
  const preview = mask ?? (Object.hasOwn(text.hidden, type) ? text.hidden[type] : undefined);
  return <li className={styles.row}>
    <span className={styles.icon}><Icon name={iconFor(type)} /></span>
    <div className={styles.details}>
      <div className={styles.line}>
        <h3><bdi>{findingLabel(language, finding)}</bdi>
          {quantity > 1 && <>{" "}<bdi className={styles.quantity}>× {quantity}</bdi></>}
        </h3>
        <RiskBadge level={severity} />
      </div>
      {(preview || demo || source === "metadata") && <p className={styles.preview}>
        {demo && <strong>{text.demo}{(source === "metadata" || preview) && " · "}</strong>}
        {source === "metadata" && text.fileMetadata}
        {source === "metadata" && preview && " · "}
        {preview && <bdi dir={mask ? "ltr" : undefined}>{preview}</bdi>}
      </p>}
      {advice && <p><bdi>{findingAdvice(language, advice)}</bdi></p>}
    </div>
  </li>;
}

export default memo(function RiskReport({ report, loading = false }) {
  const { language } = useLanguage();
  const text = appText(language);
  const { findings = [], riskLevel } = report ?? {};
  const { coverage, peopleIncomplete, vision, visionIncomplete } = incompleteCoverage(report);
  const incomplete = peopleIncomplete || visionIncomplete;
  const demo = findings.some(f => f.demo);
  let warning = text.peopleIncomplete;
  if (visionIncomplete) {
    const online = vision === "skipped" ? text.onlineUnavailable
      : vision === "failed" ? text.onlineFailed
      : text.onlineUnconfirmed;
    const local = peopleIncomplete ? text.peopleAlsoIncomplete
      : coverage && !demo ? text.localChecksRan : "";
    warning = [online, local, text.reviewCarefully].filter(Boolean).join(" ");
  }
  // Sort only this view. The preview still receives the original regions in detection order.
  const rows = findings.map((finding, index) => ({ finding, index }))
    .filter(({ finding }) => !isIncompleteWarning(finding))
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
          <h2><Icon name={incomplete ? "alert" : "scan"} />{incomplete ? text.incompleteTitle : text.resultsTitle}</h2>
          {riskLevel !== "safe" && !warningOnly && <RiskBadge level={riskLevel} overall />}
        </div>
        {incomplete && <p className={styles.warning}><bdi>{warning}</bdi></p>}
        {showSafe && <p className={styles.clear}><Icon name="check" />{text.nothingDetected}</p>}
        {count > 0 && <p><bdi>{countText(language, text.findingCount, count)}</bdi></p>}
        {!count && !showSafe && !incomplete && <p>{text.noFindings}</p>}
        {demo && <p className={styles.notice}>{text.demoNotice}</p>}
        {!count && !incomplete && <p>{text.canMiss}</p>}
      </div>}
    </div>
    {count > 0 && <ul>{groupFaces(rows).map(({ index, ...group }) =>
      <FindingCard key={index} {...group} />)}</ul>}
  </div>;
});
