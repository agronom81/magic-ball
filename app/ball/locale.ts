export type Locale = "uk" | "en";

type Messages = {
  title: string;
  language: string;
  question: string;
  ask: string;
  ready: string;
  rolling: string;
  reset: string;
  speak: string;
  listening: string;
  cancel: string;
  micHint: string;
  micDenied: string;
  micError: string;
  browserHint: string;
  guideHeading: string;
  guideText: string;
};

export const messages: Record<Locale, Messages> = {
  uk: {
    title: "Куля 60 — магічна куля відповідей", language: "Мова", question: "Напиши питання",
    ask: "Поставити питання", ready: "Можна струшувати",
    rolling: "Куля обертається…", reset: "Нове питання",
    speak: "Сказати вголос", listening: "Слухаю…", cancel: "Скасувати запис",
    micHint: "Мікрофон потрібен, щоб розпізнати запитання. Розпізнавання може потребувати мережі.",
    micDenied: "Доступ до мікрофона відхилено.",
    micError: "Диктування перервано.",
    browserHint: "Найкраще працює в Google Chrome.",
    guideHeading: "Як працює магічна куля?",
    guideText: "Введи запитання, на яке можна відповісти «так» або «ні», і натисни «Поставити питання». Якщо браузер підтримує диктування, можеш сказати запитання вголос. Куля покаже випадкову відповідь.",
  },
  en: {
    title: "Ball 60 — Magic Answer Ball", language: "Language", question: "Type your question",
    ask: "Ask a question", ready: "Ready to shake",
    rolling: "The ball is rolling…", reset: "New question",
    speak: "Speak your question", listening: "Listening…", cancel: "Cancel listening",
    micHint: "The microphone is used to recognize your question. Recognition may require a connection.",
    micDenied: "Microphone permission was denied.", micError: "Voice input was interrupted.",
    browserHint: "Works best in Google Chrome.",
    guideHeading: "How does the magic answer ball work?",
    guideText: "Type a yes-or-no question and select “Ask a question”. If your browser supports voice input, you can also ask aloud. The ball will reveal a random answer.",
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
