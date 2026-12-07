"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { messages, resolveLocale, type Locale } from "./locale";

const localeKey = "ball60.locale";

function readBrowserLocale() {
  let saved = null;
  try {
    saved = localStorage.getItem(localeKey);
  } catch {
    // Storage may be disabled by browser settings.
  }
  return resolveLocale(saved, navigator.languages, navigator.language);
}

function subscribeLocale(update: () => void) {
  window.addEventListener("languagechange", update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener("languagechange", update);
    window.removeEventListener("storage", update);
  };
}

export function BallApp() {
  const browserLocale = useSyncExternalStore(subscribeLocale, readBrowserLocale, () => "en" as const);
  const [manualLocale, setManualLocale] = useState<Locale>();
  const locale = manualLocale ?? browserLocale;
  const copy = messages[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  function changeLocale(next: Locale) {
    setManualLocale(next);
    try {
      localStorage.setItem(localeKey, next);
    } catch {
      // The selection still applies to the current page.
    }
  }

  return (
    <main className="ball-app">
      <header className="ball-header">
        <h1>{copy.title}</h1>
        <select aria-label={copy.language} value={locale}
          onChange={(event) => changeLocale(event.target.value === "uk" ? "uk" : "en")}>
          <option value="uk" lang="uk">Українська</option>
          <option value="en" lang="en">English</option>
        </select>
      </header>
    </main>
  );
}
