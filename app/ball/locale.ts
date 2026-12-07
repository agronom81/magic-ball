export type Locale = "uk" | "en";

type Messages = {
  title: string;
  language: string;
  question: string;
  ask: string;
  ready: string;
  shake: string;
  rolling: string;
  reset: string;
  speak: string;
  listening: string;
  cancel: string;
  micHint: string;
  micDenied: string;
  micError: string;
  enableMotion: string;
  motionDenied: string;
};

export const messages: Record<Locale, Messages> = {
  uk: {
    title: "Куля 60", language: "Мова", question: "Напиши питання",
    ask: "Поставити питання", ready: "Можна струшувати", shake: "Струсити",
    rolling: "Куля обертається…", reset: "Нове питання",
    speak: "Сказати вголос", listening: "Слухаю…", cancel: "Скасувати запис",
    micHint: "Мікрофон потрібен, щоб розпізнати запитання. Розпізнавання може потребувати мережі.",
    micDenied: "Доступ до мікрофона відхилено.",
    micError: "Диктування перервано.",
    enableMotion: "Увімкнути струшування", motionDenied: "Доступ до датчика руху відхилено.",
  },
  en: {
    title: "Ball 60", language: "Language", question: "Type your question",
    ask: "Ask a question", ready: "Ready to shake", shake: "Shake",
    rolling: "The ball is rolling…", reset: "New question",
    speak: "Speak your question", listening: "Listening…", cancel: "Cancel listening",
    micHint: "The microphone is used to recognize your question. Recognition may require a connection.",
    micDenied: "Microphone permission was denied.", micError: "Voice input was interrupted.",
    enableMotion: "Enable motion", motionDenied: "Motion permission was denied.",
  },
};

export function resolveLocale(
  saved: string | null,
  preferred: readonly string[],
  fallback = "",
): Locale {
  if (saved === "uk" || saved === "en") return saved;

  for (const language of preferred.length ? preferred : [fallback]) {
    const primary = language.toLowerCase().split("-")[0];
    if (primary === "uk" || primary === "en") return primary;
  }

  return "en";
}
