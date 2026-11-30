"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { APP_VIEWS } from "@/lib/routes";
import { useChat } from "@/lib/stores/chat";
import { useUi } from "@/lib/stores/ui";

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/** A dialog or popover is open: the drawer, a palette, Settings, or focus is in a panel. */
function isInOverlay(target: EventTarget | null): boolean {
  const { palette, drawerTaskId, settingsOpen } = useUi.getState();
  return (
    palette !== null ||
    drawerTaskId !== null ||
    settingsOpen ||
    (target instanceof Element && target.closest('[role="dialog"]') !== null)
  );
}

/**
 * ⌘K / Ctrl+K toggles the command palette anywhere. When not typing: N opens quick add, C opens
 * and closes the chat (unless a dialog is open), and 1 / 2 / 3 switch to Board / Week / Month
 * (unless a dialog or the chat has focus).
 */
export function GlobalShortcuts() {
  const router = useRouter();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const ui = useUi.getState();

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (ui.palette) ui.closePalette();
        else ui.openPalette("search");
        return;
      }

      const modified = event.metaKey || event.ctrlKey || event.altKey;
      if (event.defaultPrevented || event.repeat || modified || isTyping(event.target)) return;

      if (event.key.toLowerCase() === "n" && !ui.palette) {
        event.preventDefault();
        ui.openPalette("create");
        return;
      }

      if (
        event.key.toLowerCase() === "c" &&
        !ui.palette &&
        ui.drawerTaskId === null &&
        !ui.settingsOpen
      ) {
        event.preventDefault();
        useChat.getState().toggleChat();
        return;
      }

      const view = APP_VIEWS.find((candidate) => candidate.shortcut === event.key);
      if (view && !isInOverlay(event.target)) {
        event.preventDefault();
        router.push(view.href);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  return null;
}
