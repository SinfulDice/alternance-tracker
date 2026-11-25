import { randomUUID } from 'node:crypto';
import type { IdGenerator } from '../application/id-generator.js';

/** Adapter of the IdGenerator port (SPEC R183): random uuids (version 4), built into Node. */
export const uuidGenerator = {
  newId: () => randomUUID(),
} satisfies IdGenerator;
