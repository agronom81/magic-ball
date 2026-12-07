import { useEffect, useRef } from "react";

export function Waveform({ analyser }: { analyser: AnalyserNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;

    const samples = new Uint8Array(analyser.fftSize);
    const { width, height } = element;
    let frame = 0;

    function draw() {
      if (!context) return;
      analyser.getByteTimeDomainData(samples);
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
      frame = requestAnimationFrame(draw);
    }

    draw();
    return () => cancelAnimationFrame(frame);
  }, [analyser]);

  return <canvas className="voice-wave" ref={canvas} width={480} height={50} aria-hidden="true" />;
}
