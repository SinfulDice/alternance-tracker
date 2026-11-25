/**
 * In case-insensitive mode, Prisma sends the text to PostgreSQL as an ILIKE
 * pattern, where `%` means "anything" and `_` means "any one character".
 * This puts a backslash before those characters so user text is matched
 * literally: searching "100%" must not match every row.
 */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}
