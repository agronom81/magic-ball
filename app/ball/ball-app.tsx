"use client";

import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { messages, resolveLocale, type Locale } from "./locale";

import { answerText, classifyQuestion } from "./answers";
import { Ball2D } from "./ball-2d";
import { initialSession, transition } from "./session";

const motionQuery = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(update: () => void) {
  const query = matchMedia(motionQuery);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}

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
  const [session, dispatch] = useReducer(transition, initialSession);
  const { phase, question, answer, rollId } = session;
  const text = answer === null ? "" : answerText(answer, locale);
  const questionInput = useRef<HTMLInputElement>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion, () => matchMedia(motionQuery).matches, () => false,
  );

  useEffect(() => {
    if (phase !== "rolling") return;
    const timer = window.setTimeout(() => dispatch({ type: "reveal", rollId }), reducedMotion ? 0 : 680);
    return () => window.clearTimeout(timer);
  }, [phase, reducedMotion, rollId]);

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

      <div className="ball-stage">
        <Ball2D phase={phase} answerText={text} isEasterEgg={answer === "easter-egg"} />
      </div>

      <div className="ball-controls">
        <form className="question-form" onSubmit={(event) => {
          event.preventDefault();
          dispatch({ type: "submit" });
        }}>
          <label htmlFor="question">{copy.question}</label>
          <input id="question" ref={questionInput} value={question} autoComplete="off"
            readOnly={phase === "rolling" || phase === "revealed"}
            onChange={(event) => dispatch({ type: "edit", text: event.target.value })} />
          <div className="ball-actions">
            <button type="submit" disabled={phase !== "idle" || classifyQuestion(question) === "empty"}>
              {copy.ask}
            </button>
            <button type="button" className="primary-action" disabled={phase !== "ready"}
              onClick={() => dispatch({ type: "shake", random: Math.random() })}>
              {copy.shake}
            </button>
          </div>
        </form>
        <p className="ball-status" role="status" aria-atomic="true">
          {phase === "ready" && copy.ready}
          {phase === "rolling" && copy.rolling}
          {phase === "revealed" && text}
        </p>
        {phase === "revealed" && (
          <button type="button" onClick={() => {
            dispatch({ type: "reset" });
            questionInput.current?.focus();
          }}>
            {copy.reset}
          </button>
        )}
      </div>
    </main>
  );
}
