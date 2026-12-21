import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export function InvertedCanvasCursor() {
  const cursor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = cursor.current;
    if (!element || !CSS.supports("mix-blend-mode", "difference")) {
      return;
    }

    let lastTarget: Element | null = null;
    let lastCursorNone = false;

    function hide() {
      lastTarget = null;
      lastCursorNone = false;
      document.body.classList.remove("inverted-canvas-cursor-ready");
      if (element) {
        element.hidden = true;
      }
    }

    function move(event: PointerEvent) {
      if (!element) {
        return;
      }
      if (event.pointerType !== "mouse") {
        hide();
        return;
      }
      document.body.classList.toggle("inverted-canvas-cursor-ready", true);
      const target = document.elementFromPoint(event.clientX, event.clientY);
      if (!target || !target.closest(".canvas-stage")) {
        hide();
        return;
      }
      let cursorNone: boolean;
      if (target === lastTarget) {
        cursorNone = lastCursorNone;
      } else {
        cursorNone = getComputedStyle(target).cursor === "none";
        lastTarget = target;
        lastCursorNone = cursorNone;
      }
      if (!cursorNone) {
        hide();
        return;
      }
      element.style.transform = `translate(${event.clientX - 5}px, ${event.clientY - 2}px)`;
      element.hidden = false;
    }

    function leave(event: PointerEvent) {
      if (!event.relatedTarget) {
        hide();
      }
    }

    document.addEventListener("pointermove", move);
    document.addEventListener("pointerover", move);
    document.addEventListener("pointerleave", hide);
    document.addEventListener("pointerout", leave);
    document.addEventListener("pointercancel", hide);
    window.addEventListener("blur", hide);
    window.addEventListener("scroll", hide, true);
    return () => {
      document.body.classList.remove("inverted-canvas-cursor-ready");
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerover", move);
      document.removeEventListener("pointerleave", hide);
      document.removeEventListener("pointerout", leave);
      document.removeEventListener("pointercancel", hide);
      window.removeEventListener("blur", hide);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  // The body portal keeps blending outside the canvas's isolated stacking contexts.
  return createPortal(
    <div
      ref={cursor}
      className="pointer-events-none fixed top-0 left-0 z-[2147483647] h-5 w-5 [mix-blend-mode:difference] [background:white] [mask:url('/icons/figma-cursor.svg')_center_/_contain_no-repeat]"
      hidden
      aria-hidden="true"
    />,
    document.body,
  );
}
