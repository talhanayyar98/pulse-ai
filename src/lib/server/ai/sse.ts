/** A line ends at CR LF, LF or CR. */
const LINE_END = /\r\n|\r|\n/;

/** The value of a `data` field; null for any other line (comments, other fields). */
function dataOf(line: string): string | null {
  if (line === "data") return "";
  if (!line.startsWith("data:")) return null;
  const value = line.slice("data:".length);
  return value.startsWith(" ") ? value.slice(1) : value;
}

/** An event's data lines after reading one more of its lines. */
function withLine(data: string[] | null, line: string): string[] | null {
  const value = dataOf(line);
  return value === null ? data : [...(data ?? []), value];
}

/**
 * The data of each event in a stream of server-sent events, read from its text as it arrives
 * in pieces of any size (https://html.spec.whatwg.org/multipage/server-sent-events.html).
 * Only data matters here: event names, ids and retry hints are skipped, and so are events
 * without data. Unlike the spec, an event the stream ends in the middle of is still read, so
 * a missing last blank line can't lose the end of a reply.
 */
export async function* sseData(pieces: AsyncIterable<string>): AsyncGenerator<string> {
  let buffer = "";
  /** The data lines of the event being read; null until it has one. */
  let data: string[] | null = null;

  for await (const piece of pieces) {
    buffer += piece;
    for (let end = LINE_END.exec(buffer); end; end = LINE_END.exec(buffer)) {
      // A CR at the very end may be the first half of CR LF: wait for what follows it.
      if (end[0] === "\r" && end.index === buffer.length - 1) break;
      const line = buffer.slice(0, end.index);
      buffer = buffer.slice(end.index + end[0].length);
      if (line !== "") {
        data = withLine(data, line);
      } else if (data) {
        yield data.join("\n");
        data = null;
      }
    }
  }
  // A CR held back above ends the last line after all.
  data = withLine(data, buffer.endsWith("\r") ? buffer.slice(0, -1) : buffer);
  if (data) yield data.join("\n");
}
