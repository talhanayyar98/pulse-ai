"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { LIMITS } from "@/lib/domain/task";
import { useDraft } from "@/lib/hooks/use-draft";

type Mode = "write" | "preview";

// Fetched the first time a description is shown (the service worker precaches it for offline).
const MarkdownText = dynamic(
  () => import("@/components/ui/MarkdownText").then((mod) => mod.MarkdownText),
  {
    loading: () => (
      <div aria-hidden className="flex flex-col gap-2 py-1">
        <div className="h-3 w-4/5 skeleton rounded" />
        <div className="h-3 w-3/5 skeleton rounded" />
      </div>
    ),
  },
);

const MODES = [
  { value: "write", label: "Write" },
  { value: "preview", label: "Preview" },
] as const;

/** Markdown description: written in a textarea, previewed as rendered Markdown. */
export function DescriptionField({
  value,
  onCommit,
}: Readonly<{ value: string; onCommit: (description: string) => void }>) {
  const [mode, setMode] = useState<Mode>(value ? "preview" : "write");
  const { draft, setDraft, flush } = useDraft(value, onCommit);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-lg leading-none">Description</h3>
        <Segmented
          label="Description mode"
          value={mode}
          options={MODES}
          onChange={(next) => {
            flush();
            setMode(next);
          }}
        />
      </div>
      {mode === "write" ? (
        <textarea
          aria-label="Description"
          value={draft}
          maxLength={LIMITS.description}
          placeholder="Add details, links, checklists… Markdown works."
          onChange={(event) => setDraft(event.target.value)}
          onBlur={flush}
          className="min-h-40 w-full resize-y field leading-relaxed"
        />
      ) : draft ? (
        <div className="markdown animate-fade-up rounded-xl border border-line bg-canvas px-4 py-3">
          <MarkdownText source={draft} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setMode("write")}
          className="w-full rounded-xl border border-dashed border-line-strong px-4 py-6 text-sm text-fg-muted transition-colors duration-200 hover:border-brand/45 hover:bg-brand/5 hover:text-fg-secondary"
        >
          No description yet. Click to write one.
        </button>
      )}
    </div>
  );
}
