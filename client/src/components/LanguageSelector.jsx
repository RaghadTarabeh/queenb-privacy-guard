import { useLanguage } from "../context/LanguageContext.jsx";
import { uiTranslations } from "../utils/uiTranslations.js";

export default function LanguageSelector() {
  const { language, setLanguage } = useLanguage();
  const t = uiTranslations[language];

  return (
    <label className="language-selector">
      <span>{t.language}</span>
      <select
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
        aria-label={t.selectLanguage}
      >
        <option value="en">English</option>
        <option value="he">עברית</option>
        <option value="ar">العربية</option>
      </select>
    </label>
  );
}
