import { motion } from "motion/react";
import { AlertIcon, StopIcon } from "@/components/ui/icons";
import { composerOf } from "@/lib/client/chat/composer";
import { isReplying, replyFailed, replyNote, type UnsentMessage } from "@/lib/client/chat/thread";
import { cn } from "@/lib/cn";
import type { ChatErrorCode, ChatMessage } from "@/lib/domain/chat";
import { springs } from "@/lib/motion";
import { useChat } from "@/lib/stores/chat";
import { AssistantAvatar } from "./AssistantAvatar";
import { TypingDots } from "./TypingDots";

/** What a chat row shows: a saved or pending message, one the server refused, or the reply streaming in. */
export type ChatEntry =
  | { kind: "message"; message: ChatMessage }
  | { kind: "unsent"; unsent: UnsentMessage }
  | { kind: "streaming"; id: string; text: string };

const ENTER = {
  initial: { opacity: 0, y: 8, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: springs.snappy,
} as const;

const USER_BUBBLE =
  "rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-sm wrap-break-word whitespace-pre-wrap text-on-brand shadow-card";

const UNSENT_REASON: Record<ChatErrorCode, string> = {
  rate_limited: "Too many messages this minute.",
  busy: "A reply was still on its way.",
  invalid: "It couldn't be sent.",
  server: "Something went wrong.",
};

/** Your messages on the right in terracotta; the assistant's on the left in white cards. */
export function ChatMessageItem({ entry }: Readonly<{ entry: ChatEntry }>) {
  if (entry.kind === "unsent") return <UnsentItem unsent={entry.unsent} />;
  if (entry.kind === "message" && entry.message.role === "user") {
    return (
      <motion.li {...ENTER} className="flex justify-end pl-10">
        <p className={USER_BUBBLE}>{entry.message.text}</p>
      </motion.li>
    );
  }

  const text = entry.kind === "message" ? entry.message.text : entry.text;
  const streaming = entry.kind === "streaming";
  const note = entry.kind === "message" ? replyNote(entry.message) : null;
  const failed = entry.kind === "message" && replyFailed(entry.message);
  const NoteIcon = failed ? AlertIcon : StopIcon;

  return (
    <motion.li {...ENTER} className="flex items-end gap-2 pr-6" aria-busy={streaming || undefined}>
      <AssistantAvatar size="sm" />
      <div className="min-w-0 rounded-2xl rounded-bl-md border border-line bg-surface px-3.5 py-2 text-sm text-fg shadow-card">
        {streaming && text === "" ? (
          <TypingDots />
        ) : (
          text !== "" && (
            <p className="wrap-break-word whitespace-pre-wrap">
              {text}
              {streaming && (
                <span
                  aria-hidden
                  className="ml-0.5 inline-block h-3.5 w-0.5 animate-pulse rounded-full bg-brand align-[-2px]"
                />
              )}
            </p>
          )
        )}
        {note && (
          <p
            className={cn(
              "flex items-center gap-1 text-xs",
              text !== "" && "mt-1",
              failed ? "text-danger" : "text-fg-muted",
              text === "" && !failed && "italic",
            )}
          >
            <NoteIcon className="size-3.5 shrink-0" />
            {note}
          </p>
        )}
      </div>
    </motion.li>
  );
}

/** A message the server refused: faded, with why and a way to send it again. */
function UnsentItem({ unsent }: Readonly<{ unsent: UnsentMessage }>) {
  const retry = useChat((state) => state.retry);
  const canRetry = useChat((state) => state.link === "connected" && !isReplying(state));

  return (
    <motion.li {...ENTER} className="flex flex-col items-end gap-1 pl-10">
      <p className={cn(USER_BUBBLE, "opacity-60")}>{unsent.message.text}</p>
      <p className="flex flex-wrap items-center justify-end gap-x-1.5 text-xs text-danger">
        <AlertIcon className="size-3.5 shrink-0" />
        Not sent. {UNSENT_REASON[unsent.reason]}
        <button
          type="button"
          disabled={!canRetry}
          onClick={(event) => {
            // Retry turns this row back into a sent message: keep focus in the panel.
            const composer = composerOf(event.currentTarget);
            if (retry()) composer?.focus();
          }}
          className="rounded font-semibold underline-offset-2 hover:underline disabled:opacity-50"
        >
          Retry
        </button>
      </p>
    </motion.li>
  );
}
