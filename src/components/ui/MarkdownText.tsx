"use client";

import Markdown from "react-markdown";

/** Images are left out of text from elsewhere, such as the assistant's: they'd load from anywhere. */
const NO_IMAGES = ["img"];

/**
 * Renders Markdown: task descriptions and the assistant's replies. Raw HTML is not rendered
 * (react-markdown's default), so it is XSS-safe; links open in a new tab. Load it on demand:
 * the Markdown parser is the biggest library in the app, and most screens never show any.
 */
export function MarkdownText({
  source,
  images = true,
}: Readonly<{ source: string; images?: boolean }>) {
  return (
    <Markdown
      disallowedElements={images ? undefined : NO_IMAGES}
      components={{
        a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
      }}
    >
      {source}
    </Markdown>
  );
}
