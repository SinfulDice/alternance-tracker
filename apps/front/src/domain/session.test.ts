import { describe, expect, it } from 'vitest';
import { canWrite, type Me } from './session';

const user = (permissions: string[]): Me => ({
  id: 'u1',
  email: 'a@b.c',
  name: 'Ana',
  role: 'user',
  permissions,
});

describe('read-only mode', () => {
  it('R412: without APPLICATION_WRITE (demo account), the user is read-only', () => {
    expect(canWrite(user(['COMPANY_READ', 'APPLICATION_READ', 'INTERVIEW_READ']))).toBe(false);
    expect(canWrite(user(['APPLICATION_READ', 'APPLICATION_WRITE']))).toBe(true);
  });
});
