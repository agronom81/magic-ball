import { classifyQuestion } from "./answers";
import type { Locale } from "./locale";

export type SpeechLanguage = "uk-UA" | "en-US";
type VoiceEnd = "ended" | "cancelled" | "unavailable" | "denied" | "error";

export type VoiceCallbacks = {
  onPartial(text: string): void;
  onFinal(text: string): void;
  onEnd(reason: VoiceEnd): void;
  onAnalyser(node: AnalyserNode | null): void;
  onSpeechActivity(speaking: boolean): void;
};

export type VoiceSession = { abort(): void };

type SpeechResult = { isFinal: boolean; [index: number]: { transcript: string } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  start(): void;
  abort(): void;
};

type RecognitionConstructor = new () => Recognition;
type VoiceWindow = Window & {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
  webkitAudioContext?: typeof AudioContext;
};

function speechRecognition() {
  const browser = window as VoiceWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

export function supportsVoice() {
  return Boolean(speechRecognition());
}

export function speechLanguage(locale: Locale): SpeechLanguage {
  return locale === "uk" ? "uk-UA" : "en-US";
}

export function startVoice(language: SpeechLanguage, callbacks: VoiceCallbacks): VoiceSession {
  const Constructor = speechRecognition();
  let recognition: Recognition | undefined;
  let stream: MediaStream | undefined;
  let context: AudioContext | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  let active = true;

  function releaseWaveform() {
    stream?.getTracks().forEach((track) => track.stop());
    stream = undefined;
    source?.disconnect();
    source = undefined;
    analyser?.disconnect();
    if (analyser) callbacks.onAnalyser(null);
    analyser = undefined;
    if (context) void context.close().catch(() => {});
    context = undefined;
  }

  function finish(reason: VoiceEnd, abortRecognition = true) {
    if (!active) return;
    active = false;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.onspeechstart = null;
      recognition.onspeechend = null;
      if (abortRecognition) {
        try {
          recognition.abort();
        } catch {
          // Recognition may already have stopped.
        }
      }
    }
    releaseWaveform();
    callbacks.onEnd(reason);
  }

  async function startWaveform() {
    // Android's speech service can lose mic input when a parallel audio capture starts.
    if (/\bAndroid\b/i.test(navigator.userAgent)) return;
    const Audio = window.AudioContext ?? (window as VoiceWindow).webkitAudioContext;
    if (!Audio || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active) {
        input.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = input;
      context = new Audio();
      source = context.createMediaStreamSource(input);
      analyser = context.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      await context.resume();
      if (active && analyser) callbacks.onAnalyser(analyser);
    } catch {
      releaseWaveform();
    }
  }

  if (!Constructor) {
    finish("unavailable");
    return { abort: () => {} };
  }

  try {
    recognition = new Constructor();
    recognition.lang = language;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onspeechstart = () => callbacks.onSpeechActivity(true);
    recognition.onspeechend = () => callbacks.onSpeechActivity(false);
    recognition.onresult = ({ resultIndex, results }) => {
      if (!active) return;
      const interim: string[] = [];
      for (let index = resultIndex; index < results.length; index++) {
        const result = results[index];
        const text = result[0]?.transcript.trim() ?? "";
        if (!result.isFinal) interim.push(text);
        if (result.isFinal && classifyQuestion(text) !== "empty") {
          callbacks.onFinal(text);
          finish("ended");
          return;
        }
      }
      const draft = interim.join(" ").trim();
      if (draft) callbacks.onPartial(draft);
    };
    recognition.onerror = ({ error }) => {
      finish(error === "not-allowed" || error === "service-not-allowed" ? "denied" : "error");
    };
    recognition.onend = () => finish("ended", false);
    recognition.start();
    if (active) void startWaveform();
  } catch {
    finish("error");
  }

  return { abort: () => finish("cancelled") };
}
