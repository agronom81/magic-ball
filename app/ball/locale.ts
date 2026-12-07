export type Locale = "uk" | "en";

type Messages = {
  title: string;
  language: string;
};

export const messages: Record<Locale, Messages> = {
  uk: { title: "Куля 60", language: "Мова" },
  en: { title: "Ball 60", language: "Language" },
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
