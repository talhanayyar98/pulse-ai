"use client";

import { AnimatePresence } from "motion/react";
import { useId, useRef } from "react";
import { useChat } from "@/lib/stores/chat";
import { useUi } from "@/lib/stores/ui";
import { ChatBubble } from "./ChatBubble";
import { ChatPanel } from "./ChatPanel";

/**
 * The assistant chat: its bubble and, once opened, its panel. Lives outside #app-root, so the
 * phone sheet can make the page behind it inert. While a dialog or the drawer is open, their
 * backdrop covers the dock and `inert` keeps the keyboard and screen readers out of it too.
 */
export function ChatDock() {
  const open = useChat((state) => state.open);
  const session = useChat((state) => state.session);
  const dialogOpen = useUi(
    (ui) => ui.drawerTaskId !== null || ui.palette !== null || ui.settingsOpen,
  );
  const bubbleRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  return (
    <div inert={dialogOpen}>
      <ChatBubble ref={bubbleRef} panelId={panelId} />
      <AnimatePresence>
        {open && <ChatPanel key={session} id={panelId} bubbleRef={bubbleRef} />}
      </AnimatePresence>
    </div>
  );
}
