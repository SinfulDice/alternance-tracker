import { execSync } from 'node:child_process';

/**
 * Runs once before all tests: brings the test database up to date by applying
 * the migrations. `migrate deploy` only applies what is missing and never
 * asks questions (unlike `migrate dev`).
 */
export default function setup(): void {
  execSync('pnpm exec prisma migrate deploy', { stdio: 'pipe' });
}
