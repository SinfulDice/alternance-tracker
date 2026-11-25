/**
 * The Server-Sent Events text format (SPEC R321, R325), as in the course:
 *
 *   event: company.created
 *   data: {"companyId":"…","name":"Acme"}
 *   (empty line)
 *
 * The empty line ends one message. A line starting with `:` is a comment that
 * clients ignore: we use it as a heartbeat.
 */

/** One message: its name, then its data as JSON, then the empty line. */
export function sseMessage(event: string, data: object): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** SPEC R325: the heartbeat, so that proxies do not close a quiet connection. */
export const SSE_PING = ': ping\n\n';
