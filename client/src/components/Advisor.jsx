import { useState, useEffect } from "react";
import { useLanguage } from "../context/LanguageContext.jsx";
import { advisorTranslations } from "../utils/advisorTranslations.js";
import { getAdvisorAdvice } from "../api/advisorApi.js";
import "./Advisor.css";

export default function Advisor({ findings = [] }) {
  const { language, direction } = useLanguage();
  const t = advisorTranslations[language];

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

      {loading && <p>{t.loading}</p>}
      {error && <p>{t.error}</p>}

      {findings.length === 0 ? (
        <p>{t.noRisks}</p>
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
                {item?.recommendation || finding.tip}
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