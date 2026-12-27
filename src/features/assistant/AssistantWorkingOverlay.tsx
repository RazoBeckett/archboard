import { useEffect, useRef } from "react";

export type AssistantWorkingOverlayProps = {
  progress?: number | null;
};

export function AssistantWorkingOverlay({ progress }: AssistantWorkingOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const visibleProgress = typeof progress === "number" && Number.isFinite(progress);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!container || !canvas || !context) {
      return;
    }

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionPreference.matches;
    let frame = 0;
    let startedAt = performance.now();

    const draw = (timestamp: number) => {
      const { width, height } = container.getBoundingClientRect();
      if (width <= 0 || height <= 0) {
        if (!reducedMotion) {
          frame = requestAnimationFrame(draw);
        }
        return;
      }

      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * pixelRatio);
      const pixelHeight = Math.round(height * pixelRatio);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.fillStyle = "#080909";
      context.fillRect(0, 0, width, height);

      const elapsed = reducedMotion ? 0 : (timestamp - startedAt) / 1000;
      const centers = [
        {
          x: width * (0.52 + 0.32 * Math.sin(elapsed * 0.2)),
          y: height * (0.48 + 0.34 * Math.cos(elapsed * 0.16)),
          radius: Math.min(width, height) * 0.19,
          strength: 0.95,
        },
        {
          x: width * (0.46 + 0.35 * Math.sin(elapsed * 0.15 + 2.1)),
          y: height * (0.52 + 0.36 * Math.cos(elapsed * 0.18 + 1.4)),
          radius: Math.min(width, height) * 0.21,
          strength: 0.82,
        },
        {
          x: width * (0.5 + 0.37 * Math.cos(elapsed * 0.12 + 3.2)),
          y: height * (0.5 + 0.39 * Math.sin(elapsed * 0.14 + 2.5)),
          radius: Math.min(width, height) * 0.2,
          strength: 0.72,
        },
      ];
      const spacing = Math.max(16, Math.min(24, width / 42));

      for (let y = spacing / 2; y < height; y += spacing) {
        for (let x = spacing / 2; x < width; x += spacing) {
          let intensity = 0;
          for (const center of centers) {
            const dx = x - center.x;
            const dy = y - center.y;
            const sigma = center.radius;
            const gaussian = center.strength * Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
            intensity = 1 - (1 - intensity) * (1 - gaussian);
          }

          const radius = 0.75 + intensity * 2.2;
          const opacity = 0.2 + intensity * 0.8;
          const red = Math.round(22 + intensity * 32);
          const green = Math.round(54 + intensity * 73);
          const blue = Math.round(100 + intensity * 132);
          context.beginPath();
          context.arc(x, y, radius, 0, Math.PI * 2);
          context.fillStyle = `rgba(${red}, ${green}, ${blue}, ${opacity})`;
          context.fill();
        }
      }

      if (!reducedMotion) {
        frame = requestAnimationFrame(draw);
      }
    };

    const handleMotionPreferenceChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      startedAt = performance.now();
      if (reducedMotion) {
        draw(startedAt);
      } else {
        frame = requestAnimationFrame(draw);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      if (reducedMotion) {
        draw(performance.now());
      }
    });
    resizeObserver.observe(container);
    motionPreference.addEventListener("change", handleMotionPreferenceChange);
    frame = requestAnimationFrame(draw);

    return () => {
      if (frame) {
        cancelAnimationFrame(frame);
      }
      resizeObserver.disconnect();
      motionPreference.removeEventListener("change", handleMotionPreferenceChange);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-[200] cursor-progress overflow-hidden bg-[#080909] [.canvas-stage.exporting_&]:hidden"
      role="status"
      aria-label="Assistant is working"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
      <div className="absolute right-5 bottom-5 flex items-center gap-2.5 rounded-full bg-[#202121] px-4 py-2 text-[13px] font-medium text-[#69b5ff] shadow-[0_4px_16px_rgb(0_0_0_/_28%)]">
        <span>{visibleProgress ? `${Math.max(0, Math.min(100, Math.round(progress)))}%` : "Working"}</span>
        {!visibleProgress && (
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="h-1 w-1 animate-pulse rounded-full bg-[#69b5ff] motion-reduce:animate-none" />
            <span className="h-1 w-1 animate-pulse rounded-full bg-[#69b5ff] [animation-delay:150ms] motion-reduce:animate-none" />
            <span className="h-1 w-1 animate-pulse rounded-full bg-[#69b5ff] [animation-delay:300ms] motion-reduce:animate-none" />
          </span>
        )}
      </div>
    </div>
  );
}
