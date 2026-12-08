"use client";

import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { messages, resolveLocale, type Locale } from "./locale";

import { answerText, classifyQuestion } from "./answers";
import { BallView } from "./ball-view";
import { initialSession, transition } from "./session";

import { createShakeDetector, requestMotionPermission } from "./motion";
import { speechLanguage, startVoice, supportsVoice, type VoiceSession } from "./voice";
import { Waveform } from "./waveform";
import { registerWorker } from "./register-worker";

const noSubscription = () => () => {};
const motionQuery = "(prefers-reduced-motion: reduce)";
const motionSampleTimeout = 1000;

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
  const { phase, question, answer, rollId, physicalShake } = session;
  const text = answer === null ? "" : answerText(answer, locale);
  const questionInput = useRef<HTMLInputElement>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion, () => matchMedia(motionQuery).matches, () => false,
  );

  const hasVoice = useSyncExternalStore(noSubscription, supportsVoice, () => false);
  const motionPermission = useRef<ReturnType<typeof requestMotionPermission>>(null);
  const [motionAvailable, setMotionAvailable] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [voiceError, setVoiceError] = useState<"denied" | "error">();
  const activeVoice = useRef<{ locale: Locale; session?: VoiceSession } | null>(null);
  const vibratedRoll = useRef(0);

  const shake = useCallback((physical = false) => {
    dispatch({ type: "shake", random: Math.random(), physical });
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
    if (phase !== "ready") return;
    let active = true;
    let sampleTimer: number | undefined;
    const detectShake = createShakeDetector(() => shake(true));

    function onMotion(event: DeviceMotionEvent) {
      if (detectShake(event) && sampleTimer !== undefined) {
        window.clearTimeout(sampleTimer);
        sampleTimer = undefined;
        setMotionAvailable(true);
      }
    }

    async function watchMotion() {
      const permission = await motionPermission.current;
      if (!active) return;
      if (permission !== "granted") {
        shake();
        return;
      }
      // The browser may expose the API without an accelerometer.
      sampleTimer = window.setTimeout(shake, motionSampleTimeout);
      window.addEventListener("devicemotion", onMotion);
    }

    void watchMotion();
    return () => {
      active = false;
      window.clearTimeout(sampleTimer);
      window.removeEventListener("devicemotion", onMotion);
    };
  }, [phase, shake]);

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
    questionInput.current?.blur();
    motionPermission.current = requestMotionPermission();
    setMotionAvailable(false);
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
      onSpeechActivity(speaking) {
        if (activeVoice.current === current) setSpeaking(speaking);
      },
      onEnd(reason) {
        if (activeVoice.current !== current) return;
        activeVoice.current = null;
        setAnalyser(null);
        setSpeaking(false);
        if (reason === "denied") setVoiceError("denied");
        if (reason === "error" || reason === "unavailable") setVoiceError("error");
        dispatch({ type: "voice-end" });
      },
    });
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
        faceIndex={typeof answer === "number" ? answer : 0} physicalShake={physicalShake}
        reducedMotion={reducedMotion} onReveal={reveal} />

      <div className="ball-controls">
        <form className="question-form" onSubmit={(event) => {
          event.preventDefault();
          dispatch({ type: "submit", random: Math.random() });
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
            <button type="submit" className="primary-action"
              disabled={phase !== "idle" || classifyQuestion(question) === "empty"}>
              {copy.ask}
            </button>
            {hasVoice && (phase === "idle" || phase === "ready" || phase === "listening") &&
              (phase === "listening" ? (
                <button type="button" onClick={stopVoice}>{copy.cancel}</button>
              ) : (
                <button type="button" onClick={beginVoice} aria-describedby="mic-hint">{copy.speak}</button>
              ))}
          </div>
        </form>
        {hasVoice && (phase === "idle" || phase === "ready" || phase === "listening") && (
          <p className="ball-hint" id="mic-hint">{copy.micHint}</p>
        )}
        {phase === "listening" && <Waveform analyser={analyser} speaking={speaking} reducedMotion={reducedMotion} />}
        <p className="ball-status" role="status" aria-atomic="true">
          {phase === "idle" && voiceError && (voiceError === "denied" ? copy.micDenied : copy.micError)}
          {phase === "listening" && copy.listening}
          {phase === "ready" && motionAvailable && copy.ready}
          {phase === "rolling" && copy.rolling}
          {phase === "revealed" && text}
        </p>
        {phase === "revealed" && (
          <button type="button" onClick={() => {
            questionInput.current?.blur();
            dispatch({ type: "reset" });
          }}>
            {copy.reset}
          </button>
        )}
        <p className="ball-hint">{copy.browserHint}</p>
      </div>
      <section className="ball-guide" aria-labelledby="ball-guide-heading">
        <h2 id="ball-guide-heading">{copy.guideHeading}</h2>
        <p className="ball-hint">{copy.guideText}</p>
      </section>
    </main>
  );
}
