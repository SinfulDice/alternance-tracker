/** The logged-in user, as `GET /me` gives it (SPEC R310: permissions by name). */
export type Me = { id: string; email: string; name: string; role: string; permissions: string[] };

/** R412: may this user change their applications? (the demo account may not) */
export function canWrite(me: Me): boolean {
  return me.permissions.includes('APPLICATION_WRITE');
}
