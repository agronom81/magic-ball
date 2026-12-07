"use client";

import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { messages, resolveLocale, type Locale } from "./locale";

import { answerText, classifyQuestion } from "./answers";
import { BallView } from "./ball-view";
import { initialSession, transition } from "./session";

import { createShakeDetector, needsMotionPermission, requestMotionPermission } from "./motion";
import { speechLanguage, startVoice, supportsVoice, type VoiceSession } from "./voice";
import { Waveform } from "./waveform";
import { registerWorker } from "./register-worker";

const noSubscription = () => () => {};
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
  useEffect(() => {
    void registerWorker(process.env.NEXT_PUBLIC_BASE_PATH ?? "");
  }, []);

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

  const hasVoice = useSyncExternalStore(noSubscription, supportsVoice, () => false);
  const motionRequiresPermission = useSyncExternalStore(noSubscription, needsMotionPermission, () => false);
  const [motionPermission, setMotionPermission] = useState<"pending" | "granted" | "denied" | "unavailable">();
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [voiceError, setVoiceError] = useState<"denied" | "error">();
  const activeVoice = useRef<{ locale: Locale; session?: VoiceSession } | null>(null);
  const vibratedRoll = useRef(0);

  const shake = useCallback(() => {
    dispatch({ type: "shake", random: Math.random() });
  }, []);

  const stopVoice = useCallback(() => {
    activeVoice.current?.session?.abort();
  }, []);

  useEffect(() => {
    if (activeVoice.current && activeVoice.current.locale !== locale) stopVoice();
    document.documentElement.lang = locale;
  }, [locale, stopVoice]);

  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "hidden") stopVoice();
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", stopVoice);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", stopVoice);
      const voice = activeVoice.current;
      activeVoice.current = null;
      voice?.session?.abort();
    };
  }, [stopVoice]);

  useEffect(() => {
    if (phase !== "ready" || (motionRequiresPermission && motionPermission !== "granted")) return;
    const onMotion = createShakeDetector(shake);
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [phase, motionRequiresPermission, motionPermission, shake]);

  useEffect(() => {
    if (rollId === 0 || (phase !== "rolling" && phase !== "revealed") || vibratedRoll.current === rollId) return;
    vibratedRoll.current = rollId;
    navigator.vibrate?.(answer === "easter-egg" ? [100, 80, 250] : 80);
  }, [phase, rollId, answer]);

  const reveal = useCallback((id: number) => dispatch({ type: "reveal", rollId: id }), []);

  function changeLocale(next: Locale) {
    if (next !== locale) {
      stopVoice();
      setVoiceError(undefined);
    }
    setManualLocale(next);
    try {
      localStorage.setItem(localeKey, next);
    } catch {
      // The selection still applies to the current page.
    }
  }

  function beginVoice() {
    if (activeVoice.current) return;
    const current: { locale: Locale; session?: VoiceSession } = { locale };
    activeVoice.current = current;
    setVoiceError(undefined);
    dispatch({ type: "voice-start" });
    current.session = startVoice(speechLanguage(locale), {
      onPartial(text) {
        if (activeVoice.current === current) dispatch({ type: "voice-partial", text });
      },
      onFinal(text) {
        if (activeVoice.current === current) dispatch({ type: "voice-final", text });
      },
      onAnalyser(node) {
        if (activeVoice.current === current) setAnalyser(node);
      },
      onEnd(reason) {
        if (activeVoice.current !== current) return;
        activeVoice.current = null;
        setAnalyser(null);
        if (reason === "denied") setVoiceError("denied");
        if (reason === "error" || reason === "unavailable") setVoiceError("error");
        dispatch({ type: "voice-end" });
      },
    });
  }

  async function enableMotion() {
    setMotionPermission("pending");
    setMotionPermission(await requestMotionPermission());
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

      <BallView phase={phase} rollId={rollId} answerText={text} isEasterEgg={answer === "easter-egg"}
        faceIndex={typeof answer === "number" ? answer : 0} reducedMotion={reducedMotion} onReveal={reveal} />

      <div className="ball-controls">
        <form className="question-form" onSubmit={(event) => {
          event.preventDefault();
          dispatch({ type: "submit" });
        }}>
          <label htmlFor="question">{copy.question}</label>
          <input id="question" ref={questionInput} value={question} autoComplete="off"
            readOnly={phase === "rolling" || phase === "revealed"}
            onChange={(event) => {
              stopVoice();
              setVoiceError(undefined);
              dispatch({ type: "edit", text: event.target.value });
            }} />
          <div className="ball-actions">
            <button type="submit" disabled={phase !== "idle" || classifyQuestion(question) === "empty"}>
              {copy.ask}
            </button>
            <button type="button" className="primary-action" disabled={phase !== "ready"}
              onClick={shake}>
              {copy.shake}
            </button>
            {hasVoice && (phase === "idle" || phase === "ready" || phase === "listening") &&
              (phase === "listening" ? (
                <button type="button" onClick={stopVoice}>{copy.cancel}</button>
              ) : (
                <button type="button" onClick={beginVoice} aria-describedby="mic-hint">{copy.speak}</button>
              ))}
            {phase === "ready" && motionRequiresPermission &&
              (motionPermission === undefined || motionPermission === "pending") && (
                <button type="button" disabled={motionPermission === "pending"} onClick={enableMotion}>
                  {copy.enableMotion}
                </button>
              )}
          </div>
        </form>
        {hasVoice && (phase === "idle" || phase === "ready" || phase === "listening") && (
          <p className="ball-hint" id="mic-hint">{copy.micHint}</p>
        )}
        {phase === "listening" && analyser && <Waveform analyser={analyser} />}
        {phase === "ready" && motionPermission === "denied" && <p className="ball-hint">{copy.motionDenied}</p>}
        <p className="ball-status" role="status" aria-atomic="true">
          {phase === "idle" && voiceError && (voiceError === "denied" ? copy.micDenied : copy.micError)}
          {phase === "listening" && copy.listening}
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
