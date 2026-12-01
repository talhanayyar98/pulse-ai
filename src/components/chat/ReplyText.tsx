"use client";

import { lazy, Suspense } from "react";

// Fetched with the first reply (the service worker precaches it): the chat ships with every page.
const MarkdownText = lazy(() =>
  import("@/components/ui/MarkdownText").then((mod) => ({ default: mod.MarkdownText })),
);

/** An assistant reply, rendered as Markdown; its plain text shows while the renderer loads. */
export function ReplyText({ text }: Readonly<{ text: string }>) {
  return (
    <Suspense fallback={<p className="whitespace-pre-wrap">{text}</p>}>
      <MarkdownText source={text} images={false} />
    </Suspense>
  );
}
