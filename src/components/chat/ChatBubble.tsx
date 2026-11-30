"use client";

import { AnimatePresence, motion } from "motion/react";
import type { Ref } from "react";
import { ChatIcon, XIcon } from "@/components/ui/icons";
import { Kbd } from "@/components/ui/Kbd";
import { springs } from "@/lib/motion";
import { useChat } from "@/lib/stores/chat";

/**
 * Opens and closes the chat. Desktop: a terracotta circle at the bottom right that turns into
 * a close button while the panel is open. Phones: a smaller white one stacked above the + button.
 * A brass dot means a reply finished while the panel was closed.
 */
export function ChatBubble({
  ref,
  panelId,
}: Readonly<{ ref: Ref<HTMLButtonElement>; panelId: string }>) {
  const open = useChat((state) => state.open);
  const unread = useChat((state) => state.unread);
  const toggleChat = useChat((state) => state.toggleChat);

  return (
    // Phones: centred over the + button (right-5, 3.5rem wide), 0.75rem above it.
    <div className="fixed right-6 bottom-[calc(9.75rem+env(safe-area-inset-bottom))] z-40 md:bottom-6">
      <motion.button
        ref={ref}
        type="button"
        aria-label={unread ? "Pulse assistant, new reply" : "Pulse assistant"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-keyshortcuts="C"
        onClick={toggleChat}
        whileTap={{ scale: 0.88 }}
        transition={springs.press}
        className="group relative grid size-12 place-items-center rounded-full border border-line bg-surface text-brand-text shadow-lift ring-4 ring-canvas md:size-14 md:border-transparent md:bg-cta md:text-on-brand"
      >
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={open ? "close" : "chat"}
            className="grid place-items-center"
            initial={{ opacity: 0, rotate: -90, scale: 0.5 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: 90, scale: 0.5 }}
            transition={springs.snappy}
          >
            {open ? (
              <XIcon className="size-5.5 md:size-6" strokeWidth={2} />
            ) : (
              <ChatIcon className="size-5.5 md:size-6" />
            )}
          </motion.span>
        </AnimatePresence>
        <AnimatePresence>
          {unread && (
            <motion.span
              aria-hidden
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={springs.pop}
              className="absolute top-0 right-0 size-3.5 rounded-full bg-nav-accent ring-2 ring-surface"
            />
          )}
        </AnimatePresence>
        {/* Desktop hover: what it is, and its key. */}
        {!open && (
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-full mr-3 hidden translate-x-1 -translate-y-1/2 items-center gap-2 rounded-lg bg-nav px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-nav-fg opacity-0 shadow-lift transition-[opacity,translate] duration-200 group-hover:translate-x-0 group-hover:opacity-100 md:flex"
          >
            Ask Pulse
            <Kbd className="text-nav-fg-muted">C</Kbd>
          </span>
        )}
      </motion.button>
    </div>
  );
}
