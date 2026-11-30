/** Deep equality for plain JSON data (task fields, settings), where key order is stable. */
export function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
