import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export function InvertedCanvasCursor() {
  const cursor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = cursor.current;
    if (!element || !CSS.supports("mix-blend-mode", "difference")) {
      return;
    }

    function hide() {
      document.body.classList.remove("inverted-canvas-cursor-ready");
      if (element) {
        element.hidden = true;
      }
    }

    function move(event: PointerEvent) {
      if (!element) {
        return;
      }
      document.body.classList.toggle("inverted-canvas-cursor-ready", event.pointerType === "mouse");
      const target = document.elementFromPoint(event.clientX, event.clientY);
      if (
        event.pointerType !== "mouse" ||
        !target?.closest(".canvas-stage") ||
        getComputedStyle(target).cursor !== "none"
      ) {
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
  return createPortal(<div ref={cursor} className="inverted-canvas-cursor" hidden aria-hidden="true" />, document.body);
}
