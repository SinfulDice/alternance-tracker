/** Dates shown in French, in the browser's time zone (DESIGN.md: dates in mono). */

const day = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
});
const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
const full = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

/** "mar. 09/12 14:00" */
export function shortDateTime(iso: string): string {
  const date = new Date(iso);
  return `${day.format(date)} ${time.format(date)}`;
}

/** "3 déc. 2026, 10:32" */
export function longDateTime(iso: string): string {
  return full.format(new Date(iso));
}

/** A date and a time typed in the form ("2026-12-09", "14:00", local) → ISO 8601 with Z. */
export function toInstant(date: string, hour: string): string {
  return new Date(`${date}T${hour}`).toISOString();
}

export const INTERVIEW_TYPES = {
  phone: 'téléphone',
  video: 'visio',
  on_site: 'sur place',
} as const;
