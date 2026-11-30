"use client";

import { useOnline } from "@/lib/hooks/use-online";
import { useChat } from "@/lib/stores/chat";
import { AssistantAvatar } from "./AssistantAvatar";

const SUGGESTIONS = ["What's due this week?", "What's overdue?", "Plan my day"] as const;

/** A new chat: a greeting and a few questions to start from (each one sends itself). */
export function ChatEmpty() {
  const send = useChat((state) => state.send);
  const connected = useChat((state) => state.connected);
  const online = useOnline();

  return (
    <div className="flex flex-1 animate-fade-up flex-col items-center justify-center gap-5 px-6 py-8 text-center">
      <AssistantAvatar size="lg" />
      <div>
        <h3 className="text-xl">How can I help?</h3>
        <p className="mt-1 text-sm text-fg-secondary">
          Ask about what&apos;s due, what&apos;s overdue, or how to plan your day.
        </p>
      </div>
      <ul aria-label="Try asking" className="flex w-full max-w-xs flex-col gap-2">
        {SUGGESTIONS.map((question) => (
          <li key={question}>
            <button
              type="button"
              disabled={!online || !connected}
              onClick={(event) => {
                // The greeting gives way to the conversation: keep focus in the panel.
                const composer = event.currentTarget
                  .closest('[role="dialog"]')
                  ?.querySelector<HTMLTextAreaElement>("textarea");
                if (send(question)) composer?.focus();
              }}
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left text-sm text-fg shadow-card transition-[translate,border-color,box-shadow] duration-200 hover:-translate-y-px hover:border-brand/40 hover:shadow-card-hover disabled:opacity-50"
            >
              {question}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
