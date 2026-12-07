import type { Phase } from "./session";

type Ball2DProps = {
  phase: Phase;
  answerText: string;
  isEasterEgg: boolean;
};

export function Ball2D({ phase, answerText, isEasterEgg }: Ball2DProps) {
  return (
    <div className="ball-2d" data-theme={isEasterEgg ? "easter-egg" : "default"}
      data-phase={phase} aria-hidden="true">
      <div className="ball-2d-number">{isEasterEgg ? "60" : "8"}</div>
      <div className="ball-2d-lens">
        <div className="ball-2d-face">
          <div className="ball-2d-face-fill" />
          {phase === "revealed" && <span>{answerText}</span>}
        </div>
      </div>
    </div>
  );
}
