import { chooseAnswer, classifyQuestion, type AnswerId } from "./answers.ts";

export type Phase = "idle" | "listening" | "ready" | "rolling" | "revealed";

export type Session = {
  phase: Phase;
  question: string;
  answer: AnswerId | null;
  rollId: number;
  physicalShake: boolean;
};

export type SessionEvent =
  | { type: "edit" | "voice-partial" | "voice-final"; text: string }
  | { type: "voice-start" | "voice-end" | "reset" }
  | { type: "submit"; random: number }
  | { type: "shake"; random: number; physical?: boolean }
  | { type: "reveal"; rollId: number };

export const initialSession: Session = { phase: "idle", question: "", answer: null, rollId: 0, physicalShake: false };

export function transition(state: Session, event: SessionEvent): Session {
  switch (event.type) {
    case "edit":
      return state.phase === "rolling" || state.phase === "revealed"
        ? state
        : { ...state, phase: "idle", question: event.text };
    case "voice-start":
      return state.phase === "idle" || state.phase === "ready"
        ? { ...state, phase: "listening" }
        : state;
    case "voice-partial":
      return state.phase === "listening" ? { ...state, question: event.text } : state;
    case "voice-final":
      return state.phase === "listening" && classifyQuestion(event.text) !== "empty"
        ? { ...state, phase: "ready", question: event.text }
        : state;
    case "voice-end":
      return state.phase === "listening" ? { ...state, phase: "idle" } : state;
    case "submit":
    case "shake": {
      if (state.phase !== (event.type === "submit" ? "idle" : "ready")) return state;
      const kind = classifyQuestion(state.question);
      if (kind === "empty") return state;
      return {
        ...state,
        phase: "rolling",
        answer: chooseAnswer(kind, () => event.random),
        rollId: state.rollId + 1,
        physicalShake: event.type === "shake" && event.physical === true,
      };
    }
    case "reveal":
      return state.phase === "rolling" && state.rollId === event.rollId
        ? { ...state, phase: "revealed" }
        : state;
    case "reset":
      return { ...initialSession, rollId: state.rollId };
  }
}
