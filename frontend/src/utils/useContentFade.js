import { useLayoutEffect, useRef } from "react";

// Animate the existing DOM, not a keyed remount. Form input, camera state,
// scroll position and polling stay under the original page's control.
export function startContentFade(element, duration, reducedMotion = false) {
  if (!element || reducedMotion || typeof element.animate !== "function") return undefined;
  return element.animate([{ opacity: 0.30 }, { opacity: 1 }], {
    duration, easing: "cubic-bezier(.22,.65,.3,1)", fill: "none",
  });
}

export function useContentFade(transitionKey, duration = 350) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const preference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const animation = startContentFade(ref.current, duration, preference?.matches);
    const stopForReducedMotion = (event) => { if (event.matches) animation?.cancel(); };
    preference?.addEventListener?.("change", stopForReducedMotion);
    return () => {
      animation?.cancel();
      preference?.removeEventListener?.("change", stopForReducedMotion);
    };
  }, [transitionKey, duration]);
  return ref;
}
