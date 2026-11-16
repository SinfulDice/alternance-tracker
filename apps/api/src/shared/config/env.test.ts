import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.js';

const validEnv = { DATABASE_URL: 'postgresql://user:pass@localhost:5432/db' };

describe('config', () => {
  it('R20: accepts a valid environment and applies defaults', () => {
    const config = loadConfig(validEnv);
    expect(config.PORT).toBe(3000);
    expect(config.NODE_ENV).toBe('development');
  });

  it('R20: converts PORT to a number', () => {
    expect(loadConfig({ ...validEnv, PORT: '4000' }).PORT).toBe(4000);
  });

  it('R20: refuses to start without DATABASE_URL and names the variable', () => {
    expect(() => loadConfig({})).toThrowError(/DATABASE_URL/);
  });

  it('R20: refuses an invalid value and names the variable', () => {
    expect(() => loadConfig({ ...validEnv, PORT: 'abc' })).toThrowError(/PORT/);
    expect(() => loadConfig({ DATABASE_URL: 'mysql://localhost/db' })).toThrowError(/DATABASE_URL/);
  });
});
