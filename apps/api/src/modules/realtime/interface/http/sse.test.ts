import { describe, expect, it } from 'vitest';
import { SSE_PING, sseMessage } from './sse.js';

describe('SSE text format', () => {
  it('R321: event line, data line in JSON, then an empty line', () => {
    expect(sseMessage('company.created', { name: 'Acme' })).toBe(
      'event: company.created\ndata: {"name":"Acme"}\n\n',
    );
  });

  it('R325: the heartbeat is a comment line, ignored by clients', () => {
    expect(SSE_PING).toBe(': ping\n\n');
  });
});
