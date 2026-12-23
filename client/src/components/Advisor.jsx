import { useState, useEffect, useId } from "react";
import { useLanguage } from "../context/LanguageContext.jsx";
import { advisorTranslations } from "../utils/advisorTranslations.js";
import { appText, findingAdvice, findingLabel } from "../utils/appTranslations.js";
import { getAdvisorAdvice } from "../api/advisorApi.js";
import "./Advisor.css";
import SupportCard from "./SupportCard.jsx";

const coverageNotice =
  "Some checks for faces or people were unavailable. Review the photo before sharing.";

const isWarning = (finding) =>
  finding.type === "other" &&
  finding.label === "Incomplete scan" &&
  !finding.box;

const iconPaths = {
  shield: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4",
  location: "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  mail: "M3 5h18v14H3z M3 6l9 7 9-7",
  phone: "M7 3h10v18H7z M11 18h2",
  document: "M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8 M8 17h8",
  person: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M4 21v-2a8 8 0 0 1 16 0v2",
  card: "M3 5h18v14H3z M3 10h18 M7 15h4",
  screen: "M3 3h18v14H3z M12 17v4 M8 21h8",
  barcode: "M3 5v14 M7 5v14 M10 5v14 M15 5v14 M18 5v14 M21 5v14",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 11v6 M12 7h.01",
  warning: "M12 3L2 21h20z M12 9v5 M12 17h.01",
  bulb: "M9 18h6 M10 22h4 M9 15c0-2-4-3-4-8a7 7 0 0 1 14 0c0 5-4 6-4 8z",
  check: "M5 12l4 4L19 6",
};

const findingIcons = {
  gps: "location",
  address: "location",
  house_number: "location",
  street_sign: "location",
  landmark: "location",
  school: "location",
  email: "mail",
  phone: "phone",
  device: "phone",
  id_card: "document",
  id_number: "document",
  passport: "document",
  document: "document",
  package_label: "document",
  boarding_pass: "document",
  license_plate: "document",
  credit_card: "card",
  face: "person",
  person: "person",
  social_handle: "person",
  screen: "screen",
  barcode: "barcode",
  qr_code: "barcode",
};

function AdvisorIcon({ name, className = "" }) {
  return (
    <svg
      className={`advisor-icon ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={iconPaths[name] || iconPaths.shield} />
    </svg>
  );
}

function AdviceBlock({ icon, title, children, variant = "" }) {
  return (
    <div className={`advisor-detail ${variant}`}>
      <AdvisorIcon name={icon} />
      <div className="advisor-detail-content">
        <h4>{title}</h4>
        <p dir="auto">{children}</p>
      </div>
    </div>
  );
}

export default function Advisor({ report }) {
  const { language, direction } = useLanguage();
  const t = advisorTranslations[language];

  const {
    findings: allFindings = [],
    metadata,
    riskLevel,
  } = report ?? {};

  // Match the incomplete-scan logic used by RiskReport.
  const coverage = metadata?.peopleDetection;

  const peopleIncomplete =
    (coverage != null &&
      (coverage.face !== "ok" || coverage.person !== "ok")) ||
    allFindings.some(
      (finding) =>
        isWarning(finding) ||
        (typeof finding.tip === "string" &&
          finding.tip.includes(coverageNotice))
    );

  const vision = metadata?.coverage?.vision;

  const visionIncomplete =
    (report?.visionRequested === true || vision != null) &&
    vision !== "ok";

  const incomplete = peopleIncomplete || visionIncomplete;

  const demo = allFindings.some((finding) => finding.demo);

  // Coverage warnings are not actual privacy findings.
  const findings = allFindings.filter(
    (finding) => !isWarning(finding)
  );

  const showSafe =
    !incomplete &&
    !demo &&
    findings.length === 0 &&
    riskLevel === "safe";

  const [result, setResult] = useState(null);
  const [openIndex, setOpenIndex] = useState(0);
  const accordionId = useId();

  useEffect(() => {
    setOpenIndex(0);
  }, [report]);

  const typesKey = JSON.stringify(
    [...new Set(findings.map((finding) => finding.type))].sort()
  );

  const requestKey = `${language}:${typesKey}`;

  useEffect(() => {
    const types = JSON.parse(typesKey);

    if (types.length === 0) {
      setResult(null);
      return;
    }

    const controller = new AbortController();

    setResult(null);

    async function loadAdvice() {
      try {
        const data = await getAdvisorAdvice(
          types,
          language,
          controller.signal
        );

        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            advice: data.advice || [],
            error: false,
          });
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            advice: [],
            error: true,
          });
        }
      }
    }

    loadAdvice();

    return () => controller.abort();
  }, [typesKey, language, requestKey]);

  const currentResult =
    result?.key === requestKey ? result : null;

  const loading =
    findings.length > 0 && !currentResult;

  const advice = currentResult?.advice || [];
  const error = currentResult?.error;

  return (
    <section className="advisor" dir={direction} lang={language}>
      <header className="advisor-header">
        <div className="advisor-header-icon">
          <AdvisorIcon name="shield" />
        </div>

        <div className="advisor-header-text">
          <h2>{t.title}</h2>
          <p>{t.subtitle}</p>
        </div>
      </header>

      {incomplete && (
        <div className="advisor-notice advisor-notice-warning" role="status">
          <AdvisorIcon name="warning" />
          <span>{t.incompleteScan}</span>
        </div>
      )}

      {demo && (
        <div className="advisor-notice advisor-notice-warning">
          <AdvisorIcon name="info" />
          <span>{t.demoNotice}</span>
        </div>
      )}

      {loading && (
        <div className="advisor-notice advisor-notice-loading" role="status">
          <span className="advisor-spinner" aria-hidden="true" />
          <span>{t.loading}</span>
        </div>
      )}

      {error && (
        <div className="advisor-notice advisor-notice-error" role="alert">
          <AdvisorIcon name="warning" />
          <span>{t.error}</span>
        </div>
      )}

      {findings.length === 0 ? (
        showSafe ? (
          <div className="advisor-notice advisor-notice-safe">
            <AdvisorIcon name="check" />
            <span>{t.noRisks}</span>
          </div>
        ) : (
          !incomplete && (
            <div className="advisor-notice">
              <AdvisorIcon name="info" />
              <span>{t.noFindings}</span>
            </div>
          )
        )
      ) : (
        <div className="advisor-cards">
          {findings.map((finding, index) => {
            const item = advice.find(
              (a) => a.type === finding.type
            );

            const severity = ["high", "medium", "low"].includes(
              finding.severity
            )
              ? finding.severity
              : "unknown";

            const recommendation =
              item?.recommendation ||
              findingAdvice(language, typeof finding.tip === "string"
                ? finding.tip.replace(coverageNotice, "").trim()
                : "");

            const isOpen = openIndex === index;
            const titleId = `${accordionId}-title-${index}`;
            const bodyId = `${accordionId}-body-${index}`;

            return (
              <article className={`advisor-card${isOpen ? " is-open" : " is-collapsed"}`} key={index}>
                <div className="advisor-card-header">
                  <div className="advisor-finding-icon">
                    <AdvisorIcon
                      name={findingIcons[finding.type] || "shield"}
                    />
                  </div>

                  <h3 id={titleId} dir="auto">
                    {item?.title || findingLabel(language, finding)}
                  </h3>

                  <span
                    className={`advisor-severity advisor-severity-${severity}`}
                  >
                    <AdvisorIcon
                      name={severity === "low" ? "info" : "warning"}
                    />
                    {t.riskLevel}:{" "}
                    {severity === "unknown" ? appText(language).unrated : t[severity]}
                  </span>

                  <button
                    className="advisor-toggle"
                    type="button"
                    aria-labelledby={titleId}
                    aria-expanded={isOpen}
                    aria-controls={bodyId}
                    onClick={() => setOpenIndex((current) => current === index ? -1 : index)}
                  >
                    <svg className="advisor-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                </div>

                <div className="advisor-card-body" id={bodyId}>
                  {item?.explanation && (
                    <AdviceBlock
                      icon="info"
                      title={t.explanation}
                    >
                      {item.explanation}
                    </AdviceBlock>
                  )}

                  {recommendation && (
                    <AdviceBlock
                      icon="shield"
                      title={t.recommendation}
                      variant="advisor-recommendation"
                    >
                      {recommendation}
                    </AdviceBlock>
                  )}

                  {item?.prevention && (
                    <AdviceBlock
                      icon="bulb"
                      title={t.prevention}
                      variant="advisor-prevention"
                    >
                      {item.prevention}
                    </AdviceBlock>
                  )}

                  {!loading && !error && !item && (
                    <p className="advisor-unavailable">
                      {t.unavailable}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <SupportCard t={t} />
    </section>
  );
}
