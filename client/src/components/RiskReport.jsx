const LEVEL_TEXT = {
  safe:   { icon: "✅", title: "Looks safe to post" },
  low:    { icon: "🙂", title: "Almost safe: a few small things" },
  medium: { icon: "⚠️", title: "Check before posting" },
  high:   { icon: "🛑", title: "Don't post it like this" },
};

export default function RiskReport({ report }) {
  const level = LEVEL_TEXT[report.riskLevel] || LEVEL_TEXT.safe;

  return (
    <section className={`report report-${report.riskLevel}`}>
      <h2>
        {level.icon} {level.title}
      </h2>

      {report.findings.length === 0 && <p>We didn't find personal information in this photo.</p>}

      <ul>
        {report.findings.map((f, i) => (
          <li key={i} className={`finding finding-${f.severity}`}>
            <strong>{f.label}</strong>
            {f.text && <span className="found-text"> "{f.text}"</span>}
            {f.demo && <span className="demo-tag">demo</span>}
            <p>{f.tip}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
