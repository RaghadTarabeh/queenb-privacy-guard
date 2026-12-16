import { useLanguage } from "../context/LanguageContext.jsx";
import { advisorTranslations } from "../utils/advisorTranslations.js";
import "./Advisor.css";

export default function Advisor({ findings = [] }) {
  const { language, direction } = useLanguage();

  const t = advisorTranslations[language];

  return (
    <section className="advisor" dir={direction}>
      <h2>🛡️ {t.title}</h2>

      {findings.length === 0 ? (
        <p>{t.noRisks}</p>
      ) : (
        findings.map((finding, index) => (
          <div className="advisor-card" key={index}>
            <h3>{finding.label}</h3>

            <p>
              <strong>{t.riskLevel}: </strong>
              {t[finding.severity] || finding.severity}
            </p>

            <p>
              <strong>{t.recommendation}: </strong>
              {finding.tip}
            </p>
          </div>
        ))
      )}
    </section>
  );
}