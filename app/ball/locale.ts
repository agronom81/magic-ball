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
};

export const messages: Record<Locale, Messages> = {
  uk: {
    title: "Куля 60", language: "Мова", question: "Напиши питання",
    ask: "Поставити питання", ready: "Можна струшувати", shake: "Струсити",
    rolling: "Куля обертається…", reset: "Нове питання",
  },
  en: {
    title: "Ball 60", language: "Language", question: "Type your question",
    ask: "Ask a question", ready: "Ready to shake", shake: "Shake",
    rolling: "The ball is rolling…", reset: "New question",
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
