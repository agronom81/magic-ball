import type { Locale } from "./locale.ts";

const catalog = [
  ["Це безперечно", "It is certain"],
  ["Безумовно так", "It is decidedly so"],
  ["Без жодного сумніву", "Without a doubt"],
  ["Так, однозначно", "Yes, definitely"],
  ["Можеш на це покластися", "You may rely on it"],
  ["Наскільки я бачу — так", "As I see it, yes"],
  ["Найімовірніше", "Most likely"],
  ["Перспективи хороші", "Outlook good"],
  ["Так", "Yes"],
  ["Знаки вказують на «Так»", "Signs point to yes"],
  ["Відповідь туманна, спробуй ще раз", "Reply hazy, try again"],
  ["Запитай пізніше", "Ask again later"],
  ["Краще тобі зараз цього не знати", "Better not tell you now"],
  ["Зараз неможливо передбачити", "Cannot predict now"],
  ["Сконцентруйся і запитай знову", "Concentrate and ask again"],
  ["Навіть не розраховуй", "Don't count on it"],
  ["Моя відповідь — ні", "My reply is no"],
  ["Мої джерела кажуть «ні»", "My sources say no"],
  ["Перспективи не дуже хороші", "Outlook not so good"],
  ["Дуже сумнівно", "Very doubtful"],
] as const;

export type QuestionKind = "empty" | "open" | "easter-egg" | "standard";
export type AnswerId = number | "open" | "easter-egg";

export function classifyQuestion(text: string): QuestionKind {
  const normalized = text.normalize("NFKC").toLowerCase()
    .replace(/['’ʼ]/gu, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
  if (!/[\p{L}\p{N}]/u.test(normalized)) return "empty";

  if (/(?:^| )(?:трас[аиуі] (?:60|шістдесят)|interstate 60|i ?60)(?: |$)/u.test(normalized)) {
    return "easter-egg";
  }

  const openStart = /^(?:що|чого|чим|хто|кого|кому|ким|де|куди|звідки|коли|як|чому|навіщо|скільки|наскільки|чий|чия|чиє|чиї|котр(?:ий|а|е|і|ого|ому|у|им|ою|их|ими)|як(?:ий|а|е|і|ого|ому|ою|у|их|ими)|wh(?:at|en|ere|y|o|om|ose|ich)(?:s|re|d|ll|ve)?|how(?:s|d|ll)?)(?: |$)/u;
  if (openStart.test(normalized) || / (?:or|або) | чи ні$/u.test(normalized)) return "open";

  const option = normalized.indexOf(" чи ");
  const beforeChoice = option < 0 ? "" : normalized.slice(0, option);
  const introducesEmbeddedQuestion =
    /(?:^| )(?:зна(?:ти|ю|єш|є|ємо|єте|ють)|відомо|памята(?:ю|єш|є|ємо|єте|ють)|скаж(?:и|іть|еш|ете)|підкаж(?:и|іть|еш|ете)|зясу(?:й|йте)|перевір(?:те|иш)|запита(?:й|йте|єш))(?: |$)/u;
  return option >= 0 && !introducesEmbeddedQuestion.test(beforeChoice) ? "open" : "standard";
}

export function chooseAnswer(kind: Exclude<QuestionKind, "empty">, random: () => number): AnswerId {
  return kind === "standard" ? Math.floor(random() * catalog.length) : kind;
}

export function answerText(id: AnswerId, locale: Locale): string {
  if (id === "open") return locale === "uk" ? "Питання лише «Так» або «Ні»" : "Yes or no questions only";
  if (id === "easter-egg") return locale === "uk" ? "Безсумнівно" : "Without a doubt";
  return catalog[id][locale === "uk" ? 0 : 1];
}
