/**
 * Enter sends and Shift+Enter starts a new line. Enter that confirms text in an input method
 * (Japanese, Chinese, Korean…) does neither: Safari reports those presses as keyCode 229
 * without setting isComposing.
 */
export function sendsOnEnter(
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "isComposing" | "keyCode">,
): boolean {
  return event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229;
}
