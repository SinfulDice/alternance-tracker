/**
 * Port (SPEC R19, R183): "give me a new unique id".
 *
 * An entity gets its id when the domain creates it, before it is saved: it is
 * complete from the start. The real generator makes uuids
 * (`shared/infrastructure/uuid-generator.ts`); a test can give predictable ones.
 */
export type IdGenerator = { newId(): string };
