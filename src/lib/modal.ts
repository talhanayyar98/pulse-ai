import type { KeyboardEvent } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The first control in a modal layer that opening it should focus. */
export function initialFocusIn(panel: HTMLElement): HTMLElement {
  return (
    panel.querySelector<HTMLElement>("[data-autofocus]:not([disabled])") ??
    panel.querySelector<HTMLElement>(FOCUSABLE) ??
    panel
  );
}

/** Background (#app-root) is inert while any modal layer is open; counted so layers can stack. */
let openLayers = 0;
export function setBackgroundInert(open: boolean) {
  openLayers += open ? 1 : -1;
  document.getElementById("app-root")?.toggleAttribute("inert", openLayers > 0);
}

/** Keeps Tab and Shift+Tab cycling inside a modal layer. */
function trapTab(event: KeyboardEvent<HTMLElement>, panel: HTMLElement | null) {
  if (event.key !== "Tab") return;
  const focusable = [...(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
  const first = focusable[0];
  const last = focusable.at(-1);
  if (!first || !last) {
    event.preventDefault();
  } else if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Keydown for a dialog layer: Escape closes it (and goes no further, so only the top layer
 * closes), and with `trap` Tab stays inside it.
 */
export function handleDialogKeys(
  event: KeyboardEvent<HTMLElement>,
  panel: HTMLElement | null,
  { onClose, trap = true }: { onClose: () => void; trap?: boolean },
) {
  if (event.key === "Escape") {
    event.stopPropagation();
    onClose();
    return;
  }
  if (trap) trapTab(event, panel);
}
