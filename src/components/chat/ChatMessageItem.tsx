import { motion } from "motion/react";
import { StopIcon } from "@/components/ui/icons";
import type { ChatMessage } from "@/lib/domain/chat";
import { springs } from "@/lib/motion";
import { AssistantAvatar } from "./AssistantAvatar";
import { TypingDots } from "./TypingDots";

/** What a chat row shows: a saved or pending message, or the reply streaming in. */
export type ChatEntry =
  { kind: "message"; message: ChatMessage } | { kind: "streaming"; id: string; text: string };

const ENTER = {
  initial: { opacity: 0, y: 8, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: springs.snappy,
} as const;

/** Your messages on the right in terracotta; the assistant's on the left in white cards. */
export function ChatMessageItem({ entry }: Readonly<{ entry: ChatEntry }>) {
  if (entry.kind === "message" && entry.message.role === "user") {
    return (
      <motion.li {...ENTER} className="flex justify-end pl-10">
        <p className="rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-sm wrap-break-word whitespace-pre-wrap text-on-brand shadow-card">
          {entry.message.text}
        </p>
      </motion.li>
    );
  }

  const text = entry.kind === "message" ? entry.message.text : entry.text;
  const stopped = entry.kind === "message" && entry.message.status === "stopped";
  const streaming = entry.kind === "streaming";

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
        {stopped && (
          <p
            className={
              text === ""
                ? "flex items-center gap-1 text-xs text-fg-muted italic"
                : "mt-1 flex items-center gap-1 text-xs text-fg-muted"
            }
          >
            <StopIcon className="size-3.5" />
            {text === "" ? "Stopped before replying" : "Stopped"}
          </p>
        )}
      </div>
    </motion.li>
  );
}
