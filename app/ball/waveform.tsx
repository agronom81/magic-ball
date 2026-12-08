import { useEffect, useRef } from "react";

export function Waveform({ analyser, speaking, reducedMotion }: {
  analyser: AnalyserNode | null;
  speaking: boolean;
  reducedMotion: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;

    const samples = new Uint8Array(analyser?.fftSize ?? 128);
    const { width, height } = element;
    let frame = 0;

    function draw(time: number) {
      if (!context) return;
      if (analyser && !reducedMotion) {
        analyser.getByteTimeDomainData(samples);
      } else {
        // Speech events provide activity, while the animation supplies the shape.
        const phase = reducedMotion ? 0 : time / 170;
        const amplitude = speaking ? 76 : 14;
        for (let index = 0; index < samples.length; index++) {
          const position = index / (samples.length - 1);
          const envelope = Math.sin(Math.PI * position);
          const wave = Math.sin(28 * position - phase) + .35 * Math.sin(47 * position + phase);
          samples[index] = 128 + amplitude * envelope * wave;
        }
      }
      context.clearRect(0, 0, width, height);
      context.beginPath();
      context.strokeStyle = "#d3bdff";
      context.lineWidth = 2;
      samples.forEach((sample, index) => {
        const x = index * width / (samples.length - 1);
        const y = sample * height / 256;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.stroke();
      if (!reducedMotion) frame = requestAnimationFrame(draw);
    }

    draw(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [analyser, speaking, reducedMotion]);

  return <canvas className="voice-wave" ref={canvas} width={480} height={50} aria-hidden="true" />;
}
