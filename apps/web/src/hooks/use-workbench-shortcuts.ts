import { useEffect, type RefObject } from "react";

const TYPING = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/**
 * Keyboard triage for the findings list: j/k move focus to the next or previous
 * `[data-finding]` card, / focuses the filter and Escape clears the filters.
 * Active only while focus is inside the findings region. Keys typed into a form field or held with Ctrl, Alt or Meta are left alone;
 * AltGr still counts, since some layouts need it for "/".
 */
export function useWorkbenchShortcuts(
  list: RefObject<HTMLElement | null>,
  filter: RefObject<HTMLInputElement | null>,
  reset: () => void,
) {
  useEffect(() => {
    const findings = list.current;
    if (!findings) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || !filter.current) return;
      if ((event.ctrlKey || event.metaKey || event.altKey) && !event.getModifierState("AltGraph"))
        return;
      if (event.target instanceof Element && event.target.closest(TYPING)) return;
      if (event.key === "/") {
        event.preventDefault();
        filter.current.focus();
      } else if (event.key === "Escape") {
        reset();
      } else if (event.key === "j" || event.key === "k") {
        const cards = Array.from(findings.querySelectorAll<HTMLElement>("[data-finding]"));
        if (cards.length === 0) return;
        event.preventDefault();
        const step = event.key === "j" ? 1 : -1;
        const current = cards.findIndex((card) => card.contains(document.activeElement));
        const next =
          current < 0
            ? step > 0
              ? 0
              : cards.length - 1
            : Math.min(cards.length - 1, Math.max(0, current + step));
        const target = cards[next];
        if (!target) return;
        target.focus();
        target.scrollIntoView?.({ block: "nearest" });
      }
    };
    findings.addEventListener("keydown", onKeyDown);
    return () => findings.removeEventListener("keydown", onKeyDown);
  }, [list, filter, reset]);
}
