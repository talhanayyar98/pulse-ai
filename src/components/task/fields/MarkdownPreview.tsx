"use client";

import Markdown from "react-markdown";

/**
 * Renders a description. Raw HTML is not rendered (react-markdown's default), so it is
 * XSS-safe; links open in a new tab. Loaded on demand (see DescriptionField): the Markdown
 * parser is the biggest library in the app, and most screens never show a description.
 */
export function MarkdownPreview({ source }: Readonly<{ source: string }>) {
  return (
    <Markdown
      components={{
        a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
      }}
    >
      {source}
    </Markdown>
  );
}
