import { useLanguage } from "../context/LanguageContext.jsx";
import { historyText } from "../utils/historyTranslations.js";

// The Scan / My history buttons at the top of the app.
export default function PageTabs({ tab, onChange }) {
  const { language } = useLanguage();
  const text = historyText(language);
  const pages = [
    { id: "scan", icon: "🔍", label: text.scanTab },
    { id: "history", icon: "📊", label: text.historyTab },
  ];

  return (
    <nav className="tabs" aria-label={text.pages}>
      {pages.map(({ id, icon, label }) => (
        <button
          key={id}
          type="button"
          className={tab === id ? "active" : ""}
          aria-pressed={tab === id}
          onClick={() => onChange(id)}
        >
          <span aria-hidden="true">{icon}</span> {label}
        </button>
      ))}
    </nav>
  );
}
