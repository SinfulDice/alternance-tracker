/**
 * Reading a Server-Sent Events stream by hand (SPEC R328).
 *
 * The browser has `EventSource` for that (the tool of the course), but it
 * cannot send the `Authorization` header, and our access token lives in
 * memory, not in a cookie (R103). So the console reads the stream with
 * `fetch` and cuts the messages itself with this function.
 *
 * The text arrives in pieces of any size: a piece may end in the middle of a
 * message. `parseSse` returns the complete messages, and the unfinished end
 * (`rest`), to be put in front of the next piece.
 */

export type SseMessage = { event: string; data: string };

export function parseSse(buffer: string): { messages: SseMessage[]; rest: string } {
  const blocks = buffer.split('\n\n'); // an empty line ends a message
  const rest = blocks.pop() ?? ''; // the last piece is not finished yet
  const messages: SseMessage[] = [];

  for (const block of blocks) {
    let event = 'message'; // the default name in the SSE standard
    const data: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith(':')) continue; // a comment, e.g. the ": ping" heartbeat (R325)
      if (line.startsWith('event: ')) event = line.slice('event: '.length);
      if (line.startsWith('data: ')) data.push(line.slice('data: '.length));
    }
    if (data.length > 0) messages.push({ event, data: data.join('\n') });
  }
  return { messages, rest };
}
