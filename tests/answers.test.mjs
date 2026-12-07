import assert from "node:assert/strict";
import test from "node:test";
import { answerText, chooseAnswer, classifyQuestion } from "../app/ball/answers.ts";

test("classifies both languages in precedence order", () => {
  const cases = {
    empty: ["", "  ", "?! — .", "🤔"],
    "easter-egg": [
      "Що таке Траса 60?", "ТРАСИ 60", "Трасу 60", "Трасі 60",
      "Траса шістдесят", "Траси шістдесят", "Трасу шістдесят",
      "Трасі шістдесят", "What is Interstate 60?", "I-60", "I60",
    ],
    open: [
      "Що мені робити?", "Кава або чай?", "Чи піти, чи залишитися?",
      "Ти прийдеш чи ні?", "Кава чи чай?", "Підеш пішки чи поїдеш автобусом?",
      "Котрий автобус іде до центру?", "Кого запросити?", "Чим допомогти?", "What should I do?", "Coffee or tea?",
    ],
    standard: [
      "Траса 600", "Interstate 600", "мікротраса 60", "Піде дощ", "Чи піде дощ?",
      "Чи знаєш ти, де вихід?", "Ти знаєш, чи він прийде?", "Do you know where the exit is?",
    ],
  };
  for (const [kind, questions] of Object.entries(cases)) {
    for (const question of questions) assert.equal(classifyQuestion(question), kind, question);
  }
});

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
];

test("uses all twenty slots", () => {
  catalog.forEach(([uk, en], slot) => {
    const id = chooseAnswer("standard", () => (slot + 0.5) / 20);
    assert.equal(id, slot);
    assert.equal(answerText(id, "uk"), uk);
    assert.equal(answerText(id, "en"), en);
  });
  assert.equal(answerText(chooseAnswer("easter-egg", Math.random), "uk"), "Безсумнівно");
  assert.equal(answerText(chooseAnswer("open", Math.random), "en"), "Yes or no questions only");
});
