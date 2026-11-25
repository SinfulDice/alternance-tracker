/**
 * "mercredi 18 novembre 2026 à 14:05" (SPEC R174). `Intl.DateTimeFormat` is
 * built into JavaScript: it knows French month names and the Paris time zone,
 * summer time included, whatever the time zone of the server.
 */
const parisDateFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  dateStyle: 'full',
  timeStyle: 'short',
});

export function formatParisDate(date: Date): string {
  return parisDateFormat.format(date);
}
