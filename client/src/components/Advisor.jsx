
import { useState, useEffect } from "react";
import { useLanguage } from "../context/LanguageContext.jsx";
import { advisorTranslations } from "../utils/advisorTranslations.js";
import { getAdvisorAdvice } from "../api/advisorApi.js";
import "./Advisor.css";

const coverageNotice =
  "Some checks for faces or people were unavailable. Review the photo before sharing.";

const isWarning = (finding) =>
  finding.type === "other" &&
  finding.label === "Incomplete scan" &&
  !finding.box;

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
      } catch (err) {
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
    <section className="advisor" dir={direction}>
      <h2>🛡️ {t.title}</h2>

      {incomplete && (
        <p role="status">{t.incompleteScan}</p>
      )}

      {demo && <p>{t.demoNotice}</p>}

      {loading && <p>{t.loading}</p>}
      {error && <p>{t.error}</p>}

      {findings.length === 0 ? (
        showSafe ? (
          <p>{t.noRisks}</p>
        ) : (
          !incomplete && <p>{t.noFindings}</p>
        )
      ) : (
        findings.map((finding, index) => {
          const item = advice.find(
            (a) => a.type === finding.type
          );

          return (
            <div className="advisor-card" key={index}>
              <h3>{item?.title || finding.label}</h3>

              <p>
                <strong>{t.riskLevel}: </strong>
                {t[finding.severity] || finding.severity}
              </p>

              {item?.explanation && (
                <p>
                  <strong>{t.explanation}: </strong>
                  {item.explanation}
                </p>
              )}

              <p>
                <strong>{t.recommendation}: </strong>
                {item?.recommendation ||
                  (typeof finding.tip === "string"
                    ? finding.tip.replace(coverageNotice, "").trim()
                    : "")}
              </p>

              {item?.prevention && (
                <p>
                  <strong>💡 {t.prevention}: </strong>
                  {item.prevention}
                </p>
              )}

              {!loading && !error && !item && (
                <p>{t.unavailable}</p>
              )}
            </div>
          );
        })
      )}
    </section>
  );
}
