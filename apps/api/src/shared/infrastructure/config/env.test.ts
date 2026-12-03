import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.js';

const validEnv = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_SECRET: 'a-secret-that-is-long-enough-for-hs256-0123',
};

describe('config', () => {
  it('R20: accepts a valid environment and applies defaults', () => {
    const config = loadConfig(validEnv);
    expect(config.PORT).toBe(3000);
    expect(config.NODE_ENV).toBe('development');
  });

  it('R177: mail settings have development defaults, and SMTP_PORT must be a port', () => {
    const config = loadConfig(validEnv);
    expect(config.SMTP_HOST).toBe('localhost');
    expect(config.SMTP_PORT).toBe(1025);
    expect(config.MAIL_FROM).toBe('Alternance Tracker <no-reply@alternance.local>');
    expect(() => loadConfig({ ...validEnv, SMTP_PORT: 'abc' })).toThrowError(/SMTP_PORT/);
  });

  it('R20: converts PORT to a number', () => {
    expect(loadConfig({ ...validEnv, PORT: '4000' }).PORT).toBe(4000);
  });

  it('R20: refuses to start without DATABASE_URL and names the variable', () => {
    expect(() => loadConfig({ JWT_SECRET: validEnv.JWT_SECRET })).toThrowError(/DATABASE_URL/);
  });

  it('R20: refuses an invalid value and names the variable', () => {
    expect(() => loadConfig({ ...validEnv, PORT: 'abc' })).toThrowError(/PORT/);
    expect(() => loadConfig({ ...validEnv, DATABASE_URL: 'mysql://localhost/db' })).toThrowError(
      /DATABASE_URL/,
    );
  });

  it('R110: refuses to start without JWT_SECRET or with a short one', () => {
    expect(() => loadConfig({ DATABASE_URL: validEnv.DATABASE_URL })).toThrowError(/JWT_SECRET/);
    expect(() => loadConfig({ ...validEnv, JWT_SECRET: 'too-short' })).toThrowError(
      /JWT_SECRET: must be at least 32 characters/,
    );
  });

  it('R110: token lifetimes default to 15 minutes and 7 days, and can be changed', () => {
    const defaults = loadConfig(validEnv);
    expect(defaults.JWT_ACCESS_TTL).toBe('15m');
    expect(defaults.REFRESH_TOKEN_TTL_DAYS).toBe(7);

    const custom = loadConfig({ ...validEnv, JWT_ACCESS_TTL: '1h', REFRESH_TOKEN_TTL_DAYS: '30' });
    expect(custom.JWT_ACCESS_TTL).toBe('1h');
    expect(custom.REFRESH_TOKEN_TTL_DAYS).toBe(30);
  });

  it('R110: refuses invalid token lifetimes', () => {
    expect(() => loadConfig({ ...validEnv, JWT_ACCESS_TTL: 'soon' })).toThrowError(
      /JWT_ACCESS_TTL/,
    );
    expect(() => loadConfig({ ...validEnv, REFRESH_TOKEN_TTL_DAYS: '0' })).toThrowError(
      /REFRESH_TOKEN_TTL_DAYS/,
    );
  });

  it('R290: scheduled tasks on by default, every 60 minutes; JOBS_ENABLED=false turns them off', () => {
    expect(loadConfig(validEnv)).toMatchObject({ JOBS_ENABLED: true, JOBS_INTERVAL_MINUTES: 60 });
    expect(loadConfig({ ...validEnv, JOBS_ENABLED: 'false' }).JOBS_ENABLED).toBe(false);
    expect(loadConfig({ ...validEnv, JOBS_INTERVAL_MINUTES: '5' }).JOBS_INTERVAL_MINUTES).toBe(5);
    expect(() => loadConfig({ ...validEnv, JOBS_ENABLED: 'maybe' })).toThrowError(/JOBS_ENABLED/);
    expect(() => loadConfig({ ...validEnv, JOBS_INTERVAL_MINUTES: '0' })).toThrowError(
      /JOBS_INTERVAL_MINUTES/,
    );
  });
});
