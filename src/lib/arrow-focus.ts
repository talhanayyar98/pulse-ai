import type { KeyboardEvent } from "react";

/**
 * Arrow keys move focus between tasks. Items sit in groups (a board column, a calendar day,
 * the unscheduled tray), marked in the DOM with these attributes. Most groups run top to
 * bottom; `data-focus-group="row"` marks one that runs left to right.
 */
export const FOCUS_GROUP_ATTRIBUTE = "data-focus-group";
export const FOCUS_ITEM_ATTRIBUTE = "data-focus-item";

type ArrowKey = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

export interface FocusGroup {
  size: number;
  /** Items run left to right rather than top to bottom. */
  row: boolean;
}

export interface FocusSpot {
  group: number;
  index: number;
}

function isArrowKey(key: string): key is ArrowKey {
  return key === "ArrowUp" || key === "ArrowDown" || key === "ArrowLeft" || key === "ArrowRight";
}

/**
 * Where an arrow key takes focus. Along a group (↑↓ in a column, ←→ in a row) it steps to
 * the neighbouring item and stops at the ends. Across, it jumps to the nearest group that way
 * with any items, skipping empty ones: at the same position in a group like this one (or its
 * last item, if shorter), at the start of one that runs the other way. Null: nowhere to go.
 */
export function moveFocus(
  groups: readonly FocusGroup[],
  from: FocusSpot,
  key: ArrowKey,
): FocusSpot | null {
  const current = groups[from.group];
  if (!current) return null;
  const vertical = key === "ArrowUp" || key === "ArrowDown";
  const step = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;

  if (vertical !== current.row) {
    const index = from.index + step;
    return index >= 0 && index < current.size ? { group: from.group, index } : null;
  }

  for (let group = from.group + step; group >= 0 && group < groups.length; group += step) {
    const target = groups[group];
    if (!target || target.size === 0) continue;
    const index = target.row === current.row ? Math.min(from.index, target.size - 1) : 0;
    return { group, index };
  }
  return null;
}

/** Laid out and shown (hidden layouts, such as the month's chips on a phone, don't count). */
const isShown = (element: Element) => element.getClientRects().length > 0;

/**
 * A keydown handler for a view's container: moves focus when an arrow key is pressed on a
 * focused task. Callers skip it while a task is lifted, when the arrows move the task instead.
 */
export function handleArrowFocus(event: KeyboardEvent<HTMLElement>): void {
  if (!isArrowKey(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
    return;
  const target = event.target;
  if (!(target instanceof HTMLElement) || !target.hasAttribute(FOCUS_ITEM_ATTRIBUTE)) return;

  const groups = [...event.currentTarget.querySelectorAll(`[${FOCUS_GROUP_ATTRIBUTE}]`)].map(
    (group) => ({
      row: group.getAttribute(FOCUS_GROUP_ATTRIBUTE) === "row",
      items: [...group.querySelectorAll<HTMLElement>(`[${FOCUS_ITEM_ATTRIBUTE}]`)].filter(isShown),
    }),
  );
  const group = groups.findIndex(({ items }) => items.includes(target));
  if (group === -1) return;
  const index = groups[group]?.items.indexOf(target) ?? -1;

  const next = moveFocus(
    groups.map(({ row, items }) => ({ row, size: items.length })),
    { group, index },
    event.key,
  );
  // Handled either way: an arrow shouldn't also scroll the page from a task at the edge.
  event.preventDefault();
  if (next) groups[next.group]?.items[next.index]?.focus();
}
