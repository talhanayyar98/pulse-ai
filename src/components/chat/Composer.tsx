"use client";

import { AnimatePresence, motion } from "motion/react";
import { type FormEvent, type KeyboardEvent, useId, useLayoutEffect, useRef } from "react";
import { CloudOffIcon, SendIcon, StopIcon } from "@/components/ui/icons";
import { sendsOnEnter } from "@/lib/client/chat/composer";
import { isReplying } from "@/lib/client/chat/thread";
import { cn } from "@/lib/cn";
import { CHAT_COUNTER_FROM, CHAT_MAX_LENGTH, chatText } from "@/lib/domain/chat";
import { useOnline } from "@/lib/hooks/use-online";
import { springs } from "@/lib/motion";
import { useChat } from "@/lib/stores/chat";

/** Send ↔ Stop: only the icon turns over, so the button itself never moves. */
const ICON_SWAP = {
  initial: { opacity: 0, scale: 0.5, rotate: -90 },
  animate: { opacity: 1, scale: 1, rotate: 0 },
  exit: { opacity: 0, scale: 0.5, rotate: 90 },
  transition: springs.snappy,
} as const;

/**
 * A text box that grows as you type (up to about six lines). Enter sends, Shift+Enter starts a
 * new line; while a reply streams in, Send becomes Stop and you can draft the next message.
 */
export function Composer() {
  const draft = useChat((state) => state.draft);
  const setDraft = useChat((state) => state.setDraft);
  const send = useChat((state) => state.send);
  const stop = useChat((state) => state.stop);
  const connected = useChat((state) => state.link === "connected");
  const replying = useChat(isReplying);
  const online = useOnline();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const counterId = useId();
  const canSend = online && connected && !replying && chatText(draft) !== null;
  const showCounter = draft.length >= CHAT_COUNTER_FROM;

  // Grow with the text: measure from a collapsed height, then add the borders back.
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    const borders = textarea.offsetHeight - textarea.clientHeight;
    textarea.style.height = `${textarea.scrollHeight + borders}px`;
  }, [draft]);

  // Both hand focus back to the text box, so you can keep typing.
  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (canSend && send(draft)) setDraft("");
    textareaRef.current?.focus();
  }

  function stopReply() {
    stop();
    textareaRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!sendsOnEnter(event.nativeEvent)) return;
    event.preventDefault();
    submit();
  }

  return (
    <form
      onSubmit={submit}
      className="border-t border-line bg-surface px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:pb-3"
    >
      {!online && (
        <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-fg-muted">
          <CloudOffIcon className="size-4" />
          Chat needs a connection
        </p>
      )}
      <div className="flex items-end gap-2 rounded-2xl border border-line-strong bg-surface py-1.5 pr-1.5 pl-3.5 transition-[border-color,box-shadow] duration-150 focus-within:border-focus focus-within:shadow-[0_0_0_3px_rgb(59_130_246/0.18)]">
        <textarea
          ref={textareaRef}
          data-autofocus
          rows={1}
          aria-label="Message Pulse assistant"
          aria-describedby={showCounter ? counterId : undefined}
          placeholder="Ask about your tasks…"
          maxLength={CHAT_MAX_LENGTH}
          disabled={!online}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          // 16px on phones: iOS zooms the page into any smaller text box on focus.
          className="max-h-36 flex-1 resize-none self-center bg-transparent py-1.5 text-base text-fg placeholder:text-fg-muted focus-visible:outline-none disabled:opacity-50 md:text-sm"
        />
        {/* One button that turns into Stop while a reply streams in. */}
        <button
          type={replying ? "button" : "submit"}
          aria-label={replying ? "Stop" : "Send"}
          aria-keyshortcuts={replying ? undefined : "Enter"}
          // Stop reaches the server only while connected.
          disabled={replying ? !connected : !canSend}
          onClick={replying ? stopReply : undefined}
          className={cn(
            "grid size-9 shrink-0 place-items-center overflow-hidden rounded-full transition-[background-color,color,box-shadow] duration-200",
            replying
              ? "bg-nav text-nav-fg hover:bg-nav-raised disabled:opacity-50"
              : "bg-cta text-on-brand shadow-cta disabled:bg-sunken disabled:bg-none disabled:text-fg-muted disabled:shadow-none",
          )}
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={replying ? "stop" : "send"} className="grid" {...ICON_SWAP}>
              {replying ? (
                <StopIcon className="size-4.5" />
              ) : (
                <SendIcon className="size-4.5" strokeWidth={2.25} />
              )}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>
      {showCounter && (
        <p
          id={counterId}
          className={cn(
            "mt-1 text-right text-xs tabular-nums",
            draft.length >= CHAT_MAX_LENGTH ? "text-danger" : "text-fg-muted",
          )}
        >
          {draft.length.toLocaleString()} / {CHAT_MAX_LENGTH.toLocaleString()}
        </p>
      )}
    </form>
  );
}
