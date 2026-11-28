import { normalizeLabels, type Priority } from "./task";

export interface QuickAddResult {
  title: string;
  labels: string[];
  priority: Priority | null;
}

// A Map, so a word like "!constructor" can't match something on Object.prototype.
const PRIORITY_TOKENS = new Map<string, Priority>([
  ["low", "low"],
  ["med", "medium"],
  ["medium", "medium"],
  ["high", "high"],
  ["urgent", "urgent"],
]);

const LABEL_TOKEN = /^#([\p{L}\p{N}_-]+)$/u;
const PRIORITY_TOKEN = /^!(\p{L}+)$/u;

function readToken(word: string): { label: string } | { priority: Priority } | null {
  const label = LABEL_TOKEN.exec(word)?.[1];
  if (label) return { label };
  const priority = PRIORITY_TOKENS.get(PRIORITY_TOKEN.exec(word)?.[1]?.toLowerCase() ?? "");
  return priority ? { priority } : null;
}

export interface FinishedToken {
  /** The input without the token; the space before it stays, ready for the next word. */
  rest: string;
  token: { label: string } | { priority: Priority };
}

/**
 * The `#label` or `!priority` word just finished with a space, lifted out of the input so it
 * can show as a chip while the title is still being typed. Null for any other input.
 */
export function takeFinishedToken(input: string): FinishedToken | null {
  const match = /(^|\s)(\S+)\s$/u.exec(input);
  const word = match?.[2];
  if (!match || !word) return null;
  const token = readToken(word);
  if (!token) return null;
  return { rest: input.slice(0, match.index + (match[1]?.length ?? 0)), token };
}

/**
 * Parses quick-add input such as "Pay rent #home !high".
 * `#word` adds a label, `!low|!med|!medium|!high|!urgent` sets priority (last one wins);
 * every other word is part of the title. Unknown `!tokens` stay in the title.
 */
export function parseQuickAdd(input: string): QuickAddResult {
  const titleWords: string[] = [];
  const labels: string[] = [];
  let priority: Priority | null = null;

  for (const word of input.trim().split(/\s+/)) {
    const token = readToken(word);
    if (token && "label" in token) labels.push(token.label);
    else if (token) priority = token.priority;
    else if (word) titleWords.push(word);
  }

  return { title: titleWords.join(" "), labels: normalizeLabels(labels), priority };
}
