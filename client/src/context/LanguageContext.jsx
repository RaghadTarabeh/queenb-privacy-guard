import { createContext, useContext, useEffect, useState } from "react";
import { createContext, useContext, useState, useEffect } from "react";

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem("language");
    return ["en", "he", "ar"].includes(saved) ? saved : "en";
    try {
      const saved = localStorage.getItem("language");
      return ["en", "he", "ar"].includes(saved) ? saved : "en";
    } catch {
      // Fall back to English if localStorage is unavailable.
      return "en";
    }
  });

  const direction = language === "en" ? "ltr" : "rtl";

  useEffect(() => {
    localStorage.setItem("language", language);
    try {
      localStorage.setItem("language", language);
    } catch {
      // Keep language switching functional if storage fails.
    }

    document.documentElement.lang = language;
    document.documentElement.dir = direction;
  }, [language, direction]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, direction }}>
    <LanguageContext.Provider
      value={{ language, setLanguage, direction }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
}
