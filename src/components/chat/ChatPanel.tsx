"use client";

import { motion, useIsPresent } from "motion/react";
import {
  type KeyboardEvent,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { replyNote } from "@/lib/client/chat/thread";
import { cn } from "@/lib/cn";
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/use-media-query";
import { handleDialogKeys, initialFocusIn, setBackgroundInert } from "@/lib/modal";
import { springs } from "@/lib/motion";
import { useChat } from "@/lib/stores/chat";
import { ChatHeader } from "./ChatHeader";
import { Composer } from "./Composer";
import { MessageList } from "./MessageList";
import { ReplyText } from "./ReplyText";

const MOTION = {
  // Springs out of the bubble's corner.
  desktop: {
    initial: { opacity: 0, scale: 0.6, y: 24 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.8, y: 16 },
    transition: springs.dialog,
  },
  phone: {
    initial: { y: "100%" },
    animate: { y: 0 },
    exit: { y: "100%" },
    transition: springs.drawer,
  },
} as const;

/** Reads each finished reply out once (the streaming text itself isn't announced). */
function ReplyAnnouncer() {
  const last = useChat((state) => state.messages.at(-1));
  // Only replies that finish while the panel is open.
  const [lastOnOpen] = useState(last?.id);
  const announce = last?.role === "assistant" && last.id !== lastOnOpen;
  const note = announce ? replyNote(last) : null;
  // Rendered, so screen readers don't read out the Markdown's asterisks.
  return (
    <div role="status" className="sr-only">
      {announce && last.text !== "" && <ReplyText text={last.text} />}
      {note && <p>({note})</p>}
    </div>
  );
}

/**
 * Desktop: a floating card above the bubble that leaves the page usable, so you can keep
 * working while you chat; on short windows it stops below the view header, keeping New task
 * reachable. Phones: a full-screen sheet that is modal like the other dialogs. Esc closes
 * either, handing focus back to the bubble.
 */
export function ChatPanel({
  id,
  bubbleRef,
}: Readonly<{ id: string; bubbleRef: RefObject<HTMLButtonElement | null> }>) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const closeChat = useChat((state) => state.closeChat);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const isPresent = useIsPresent();
  const modal = !isDesktop && isPresent;

  // Layout effect: typing straight after pressing C lands in the text box.
  useLayoutEffect(() => {
    if (panelRef.current) initialFocusIn(panelRef.current).focus();
  }, []);

  useLayoutEffect(() => {
    if (!modal) return;
    setBackgroundInert(true);
    return () => setBackgroundInert(false);
  }, [modal]);

  // Closing: if focus was in the panel (or nowhere), it goes back to the bubble.
  useLayoutEffect(() => {
    if (isPresent) return;
    const active = document.activeElement;
    if (!active || active === document.body || panelRef.current?.contains(active)) {
      bubbleRef.current?.focus();
    }
  }, [isPresent, bubbleRef]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    handleDialogKeys(event, panelRef.current, { onClose: closeChat, trap: modal });
  }

  return (
    <motion.div
      ref={panelRef}
      id={id}
      role="dialog"
      aria-labelledby={titleId}
      aria-modal={modal || undefined}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      // A closing panel is decoration only.
      inert={!isPresent}
      style={{ originX: 1, originY: 1 }}
      className={cn(
        "fixed inset-0 z-50 flex flex-col overflow-hidden bg-canvas outline-none md:inset-auto md:right-6 md:bottom-24 md:h-[min(36rem,calc(100dvh-12rem))] md:w-96 md:rounded-2xl md:border md:border-line md:shadow-lift",
        !isPresent && "pointer-events-none",
      )}
      {...MOTION[isDesktop ? "desktop" : "phone"]}
    >
      <ChatHeader titleId={titleId} />
      <MessageList />
      <Composer />
      <ReplyAnnouncer />
    </motion.div>
  );
}
