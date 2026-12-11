import type { RefObject } from "react";
import { useLayoutEffect } from "react";

/** Publish committed values to long-lived browser and assistant event handlers. */
export function useLatestValue<T>(ref: RefObject<T>, value: T): void {
  useLayoutEffect(() => {
    ref.current = value;
  }, [ref, value]);
}
