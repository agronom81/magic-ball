import { useEffect, useRef, useState } from "react";
import { Ball2D } from "./ball-2d";
import type { BallScene, SceneFrame } from "./scene";

type BallViewProps = Pick<SceneFrame, "phase" | "rollId" | "answerText" | "isEasterEgg"> & {
  faceIndex: number;
  physicalShake: boolean;
  reducedMotion: boolean;
  onReveal(rollId: number): void;
};

export function BallView({
  phase, rollId, answerText, isEasterEgg, faceIndex, physicalShake, reducedMotion, onReveal,
}: BallViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<BallScene | null>(null);
  const [renderer, setRenderer] = useState<"pending" | "3d" | "fallback">("pending");
  const rollStart = useRef({ id: 0, time: 0, startedInFallback: false });
  const bouncing = phase === "rolling" && physicalShake && !reducedMotion;

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let active = true;

    function fallback() {
      const previous = scene.current;
      scene.current = null;
      previous?.dispose();
      if (active) setRenderer("fallback");
    }

    // Leave a painted 2D ball in place before loading the optional 3D bundle.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        void import("./scene").then(({ createBallScene }) => {
          if (!active) return;
          scene.current = createBallScene(element, fallback);
          setRenderer("3d");
        }).catch(fallback);
      });
    });

    return () => {
      active = false;
      cancelAnimationFrame(frame);
      fallback();
    };
  }, []);

  useEffect(() => {
    const rolling = phase === "rolling";
    if (rolling && rollStart.current.id !== rollId) {
      rollStart.current = { id: rollId, time: performance.now(), startedInFallback: renderer === "fallback" };
    }
    let frame = 0;
    function draw(now: number) {
      const instant = reducedMotion || (!bouncing && renderer === "fallback" && !rollStart.current.startedInFallback);
      const duration = renderer === "3d" ? 2450 : 1150;
      const elapsed = now - rollStart.current.time;
      const progress = instant ? 1 : Math.min(1, elapsed / duration);
      const floating = phase === "revealed" && renderer === "3d" && !reducedMotion;
      const floatTime = floating ? Math.max(0, (elapsed - duration) / 1000) : 0;
      try {
        scene.current?.update({ phase, rollId, answerText, isEasterEgg, faceIndex, progress, floatTime });
      } catch {
        const failedScene = scene.current;
        scene.current = null;
        failedScene?.dispose();
        setRenderer("fallback");
        if (rolling && !bouncing) onReveal(rollId);
        return;
      }
      if (rolling && progress >= 1) onReveal(rollId);
      else if (rolling || floating) frame = requestAnimationFrame(draw);
    }

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [phase, rollId, answerText, isEasterEgg, faceIndex, bouncing, reducedMotion, onReveal, renderer]);

  return (
    <div className="ball-stage" data-renderer={renderer === "3d" ? "3d" : "2d"} data-bouncing={bouncing || undefined}>
      {renderer !== "3d" && <Ball2D phase={phase} answerText={answerText} isEasterEgg={isEasterEgg} />}
      <canvas className="ball-canvas" ref={canvas} aria-hidden="true" />
    </div>
  );
}
