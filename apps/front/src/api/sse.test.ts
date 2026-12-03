import { describe, expect, it } from 'vitest';
import { parseSse } from './sse';

describe('parseSse (SPEC R328)', () => {
  it('R411 (R328, R321): cuts complete messages into event + data', () => {
    const { messages, rest } = parseSse(
      'event: ready\ndata: {}\n\nevent: company.created\ndata: {"name":"Acme"}\n\n',
    );
    expect(messages).toEqual([
      { event: 'ready', data: '{}' },
      { event: 'company.created', data: '{"name":"Acme"}' },
    ]);
    expect(rest).toBe('');
  });

  it('R411 (R328): keeps an unfinished message for the next piece of text', () => {
    const first = parseSse('event: ready\ndata: {}\n\nevent: user.upd');
    expect(first.messages).toHaveLength(1);
    expect(first.rest).toBe('event: user.upd');

    const second = parseSse(first.rest + 'ated\ndata: {"name":"Ana"}\n\n');
    expect(second.messages).toEqual([{ event: 'user.updated', data: '{"name":"Ana"}' }]);
  });

  it('R411 (R325): ignores the ": ping" heartbeat', () => {
    expect(parseSse(': ping\n\n: ping\n\n').messages).toEqual([]);
  });
});
