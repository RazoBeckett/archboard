import { useEffect, useRef } from "react";

export type AssistantWorkingOverlayProps = {
  progress?: number | null;
  targetNodeIds?: ReadonlyArray<string> | null;
};

type OverlayRegion = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export function AssistantWorkingOverlay({ progress, targetNodeIds }: AssistantWorkingOverlayProps) {
  const workspaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const badgeRef = useRef<HTMLDivElement>(null);
  const visibleProgress = typeof progress === "number" && Number.isFinite(progress);
  const targetIdsRef = useRef(targetNodeIds);

  useEffect(() => {
    targetIdsRef.current = targetNodeIds;
  }, [targetNodeIds]);

  useEffect(() => {
    const workspace = workspaceRef.current?.parentElement;
    const canvas = canvasRef.current;
    const badge = badgeRef.current;
    const context = canvas?.getContext("2d");
    if (!workspace || !canvas || !badge || !context) {
      return;
    }

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionPreference.matches;
    let frame = 0;
    let startedAt = performance.now();

    const getRegions = (workspaceRect: DOMRect): Array<OverlayRegion> => {
      const nodeElements = Array.from(workspace.querySelectorAll<HTMLElement>(".react-flow__node[data-id]"));
      if (!nodeElements.length) {
        return [{ x: 0, y: 0, width: workspaceRect.width, height: workspaceRect.height }];
      }

      const targetIds = targetIdsRef.current;
      const targets = targetIds?.length
        ? nodeElements.filter((element) => targetIds.includes(element.dataset.id ?? ""))
        : nodeElements;
      const selectedElements = targets.length ? targets : nodeElements;
      const rects = selectedElements.map((element) => element.getBoundingClientRect());

      if (!targetIds?.length) {
        workspace.querySelectorAll<HTMLElement>(".edge-label").forEach((element) => {
          rects.push(element.getBoundingClientRect());
        });
      }

      if (targetIds?.length && targets.length) {
        return rects.map((rect) => ({
          x: rect.left - workspaceRect.left - 4,
          y: rect.top - workspaceRect.top - 4,
          width: rect.width + 8,
          height: rect.height + 8,
        }));
      }

      const left = Math.min(...rects.map((rect) => rect.left)) - workspaceRect.left - 6;
      const top = Math.min(...rects.map((rect) => rect.top)) - workspaceRect.top - 6;
      const right = Math.max(...rects.map((rect) => rect.right)) - workspaceRect.left + 6;
      const bottom = Math.max(...rects.map((rect) => rect.bottom)) - workspaceRect.top + 6;
      return [{ x: left, y: top, width: right - left, height: bottom - top }];
    };

    const draw = (timestamp: number) => {
      const workspaceRect = workspace.getBoundingClientRect();
      const { width, height } = workspaceRect;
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
      context.clearRect(0, 0, width, height);

      const elapsed = reducedMotion ? 0 : (timestamp - startedAt) / 1000;
      const regions = getRegions(workspaceRect);
      const style = window.getComputedStyle(workspaceRef.current ?? workspace);
      const backgroundColor = style.backgroundColor;
      const dotColor = style.color;
      let badgeRight = 0;
      let badgeBottom = 0;
      const spacing = 22;

      for (const region of regions) {
        const right = region.x + region.width;
        const bottom = region.y + region.height;
        badgeRight = Math.max(badgeRight, right);
        badgeBottom = Math.max(badgeBottom, bottom);

        context.save();
        context.beginPath();
        context.rect(region.x, region.y, region.width, region.height);
        context.clip();
        context.fillStyle = style.getPropertyValue("--assistant-overlay-background").trim() || backgroundColor;
        context.fillRect(region.x, region.y, region.width, region.height);

        const sigma = Math.max(28, Math.min(region.width, region.height) * 0.2);
        const centers = [
          {
            x: region.x + region.width * (0.52 + 0.32 * Math.sin(elapsed * 0.2)),
            y: region.y + region.height * (0.48 + 0.34 * Math.cos(elapsed * 0.16)),
            strength: 0.95,
          },
          {
            x: region.x + region.width * (0.46 + 0.35 * Math.sin(elapsed * 0.15 + 2.1)),
            y: region.y + region.height * (0.52 + 0.36 * Math.cos(elapsed * 0.18 + 1.4)),
            strength: 0.82,
          },
          {
            x: region.x + region.width * (0.5 + 0.37 * Math.cos(elapsed * 0.12 + 3.2)),
            y: region.y + region.height * (0.5 + 0.39 * Math.sin(elapsed * 0.14 + 2.5)),
            strength: 0.72,
          },
        ];
        const firstX = Math.floor(region.x / spacing) * spacing;
        const firstY = Math.floor(region.y / spacing) * spacing;

        for (let y = firstY; y < bottom; y += spacing) {
          for (let x = firstX; x < right; x += spacing) {
            let intensity = 0;
            for (const center of centers) {
              const dx = x - center.x;
              const dy = y - center.y;
              const gaussian = center.strength * Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
              intensity = 1 - (1 - intensity) * (1 - gaussian);
            }

            context.beginPath();
            context.arc(x, y, 0.75 + intensity * 2.2, 0, Math.PI * 2);
            context.globalAlpha = 0.16 + intensity * 0.84;
            context.fillStyle = dotColor;
            context.fill();
          }
        }

        context.restore();
      }

      const badgeWidth = badge.offsetWidth;
      const badgeHeight = badge.offsetHeight;
      badge.style.left = `${Math.max(8, Math.min(width - badgeWidth - 8, badgeRight - badgeWidth - 12))}px`;
      badge.style.top = `${Math.max(8, Math.min(height - badgeHeight - 8, badgeBottom - badgeHeight - 12))}px`;

      if (!reducedMotion) {
        frame = requestAnimationFrame(draw);
      }
    };

    const drawStatic = () => {
      if (reducedMotion) {
        draw(performance.now());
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

    const resizeObserver = new ResizeObserver(drawStatic);
    resizeObserver.observe(workspace);
    const viewport = workspace.querySelector(".react-flow__viewport");
    if (viewport) {
      resizeObserver.observe(viewport);
    }
    const observeDiagramNodes = () => {
      workspace.querySelectorAll<HTMLElement>(".react-flow__node[data-id]").forEach((element) => {
        resizeObserver.observe(element);
      });
    };
    observeDiagramNodes();
    const mutationObserver = new MutationObserver(() => {
      observeDiagramNodes();
      drawStatic();
    });
    if (viewport) {
      mutationObserver.observe(viewport, {
        attributes: true,
        childList: true,
        subtree: true,
        attributeFilter: ["style"],
      });
    }
    mutationObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    motionPreference.addEventListener("change", handleMotionPreferenceChange);
    frame = requestAnimationFrame(draw);

    return () => {
      if (frame) {
        cancelAnimationFrame(frame);
      }
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      motionPreference.removeEventListener("change", handleMotionPreferenceChange);
    };
  }, []);

  return (
    <div
      ref={workspaceRef}
      className="pointer-events-none absolute inset-0 z-[10] overflow-hidden bg-transparent text-[#367fe8] [--assistant-overlay-background:#f8fbfd] dark:[--assistant-overlay-background:#080909] [.canvas-stage.exporting_&]:hidden"
      role="status"
      aria-label="Assistant is working"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
      <div
        ref={badgeRef}
        className="absolute flex items-center gap-2.5 rounded-full bg-[#202121] px-4 py-2 text-[13px] font-medium text-[#69b5ff] shadow-[0_4px_16px_rgb(0_0_0_/_28%)]"
      >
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
