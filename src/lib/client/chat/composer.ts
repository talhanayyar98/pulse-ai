/**
 * Enter sends and Shift+Enter starts a new line. Enter that confirms text in an input method
 * (Japanese, Chinese, Korean…) does neither: Safari reports those presses as keyCode 229
 * without setting isComposing.
 */
/**
 * The chat's text box, found from anything inside the panel. Look it up before the clicked
 * control goes away (an example question, Retry), then focus it.
 */
export function composerOf(from: Element): HTMLTextAreaElement | null {
  return from.closest('[role="dialog"]')?.querySelector("textarea") ?? null;
}

export function sendsOnEnter(
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "isComposing" | "keyCode">,
): boolean {
  return event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229;
}
