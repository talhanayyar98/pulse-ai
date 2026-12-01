"use client";

import { AnimatePresence } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDownIcon } from "@/components/ui/icons";
import { prefersReducedMotion } from "@/lib/motion";
import { useChat } from "@/lib/stores/chat";
import { ChatEmpty } from "./ChatEmpty";
import { type ChatEntry, ChatMessageItem } from "./ChatMessageItem";

/** A message keeps its key from pending to saved, or to unsent and back. */
function entryKey(entry: ChatEntry): string {
  switch (entry.kind) {
    case "message":
      return entry.message.id;
    case "unsent":
      return entry.unsent.message.id;
    case "streaming":
      return entry.id;
  }
}

/** This close to the end (px) still counts as reading the latest. */
const BOTTOM_SLACK = 48;

/** The conversation, or the greeting while there's none. */
export function MessageList() {
  const messages = useChat((state) => state.messages);
  const pending = useChat((state) => state.pending);
  const unsent = useChat((state) => state.unsent);
  const streaming = useChat((state) => state.streaming);

  const entries: ChatEntry[] = [...messages, ...pending].map((message) => ({
    kind: "message",
    message,
  }));
  if (streaming) entries.push({ kind: "streaming", id: streaming.id, text: streaming.text });
  if (unsent) entries.push({ kind: "unsent", unsent });
  // Remounted after New chat, so scroll-following starts afresh.
  return entries.length === 0 ? <ChatEmpty /> : <Conversation entries={entries} />;
}

/**
 * Oldest first. It follows new text while you're at the bottom and leaves you where you are if
 * you've scrolled up (with a "Latest" button to jump back). Sending a message always jumps to
 * the end.
 */
function Conversation({ entries }: Readonly<{ entries: ChatEntry[] }>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [atBottom, setAtBottom] = useState(true);

  const lastSent = entries.findLast(
    (entry) => entry.kind === "message" && entry.message.role === "user",
  );
  const lastSentId = lastSent?.kind === "message" ? lastSent.message.id : undefined;
  useLayoutEffect(() => {
    following.current = true;
  }, [lastSentId]);

  useLayoutEffect(() => {
    const list = scrollRef.current;
    if (list && following.current) list.scrollTop = list.scrollHeight;
  }, [entries]);

  function onScroll() {
    const list = scrollRef.current;
    if (!list) return;
    const near = list.scrollHeight - list.scrollTop - list.clientHeight <= BOTTOM_SLACK;
    following.current = near;
    setAtBottom(near);
  }

  function jumpToLatest() {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex-1 overflow-y-auto overscroll-contain px-3 py-4"
      >
        <ol aria-label="Conversation" className="flex flex-col gap-3">
          {/* Messages already there when the panel opens don't animate in again. */}
          <AnimatePresence initial={false}>
            {entries.map((entry) => (
              <ChatMessageItem key={entryKey(entry)} entry={entry} />
            ))}
          </AnimatePresence>
        </ol>
      </div>
      {!atBottom && (
        <button
          type="button"
          onClick={jumpToLatest}
          className="absolute bottom-3 left-1/2 flex -translate-x-1/2 animate-fade-up items-center gap-1 rounded-full bg-nav px-3 py-1.5 text-xs font-medium text-nav-fg shadow-lift"
        >
          <ArrowDownIcon className="size-3.5" />
          Latest
        </button>
      )}
    </div>
  );
}
