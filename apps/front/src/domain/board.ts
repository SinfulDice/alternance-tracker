import type { ApplicationStatus } from './statuses';

/**
 * The kanban (SPEC R406): which column each application goes to, in which
 * order, and how long it has been in its status. Pure functions: no React,
 * no fetch, so they are tested on their own.
 */

export type ColumnId = Exclude<ApplicationStatus, 'accepted' | 'declined' | 'rejected'> | 'done';

export type Column = { id: ColumnId; label: string; statuses: readonly ApplicationStatus[] };

/** R406: one column per active status, then the three final ones together. */
export const COLUMNS: readonly Column[] = [
  { id: 'draft', label: 'brouillon', statuses: ['draft'] },
  { id: 'sent', label: 'envoyée', statuses: ['sent'] },
  { id: 'viewed', label: 'vue', statuses: ['viewed'] },
  { id: 'interview', label: 'entretien', statuses: ['interview'] },
  { id: 'no_response', label: 'sans réponse', statuses: ['no_response'] },
  { id: 'offer', label: 'offre', statuses: ['offer'] },
  { id: 'done', label: 'terminées', statuses: ['accepted', 'declined', 'rejected'] },
];

/** What a line of the kanban shows (R406). */
export type Card = {
  id: string;
  status: ApplicationStatus;
  company: string;
  title: string;
  updatedAt: string;
};

/**
 * Puts each card in its column. Inside a column, the most recently moved
 * first: it is the one you are thinking about.
 */
export function groupByColumn(cards: readonly Card[]): Map<ColumnId, Card[]> {
  const columns = new Map<ColumnId, Card[]>(COLUMNS.map((column) => [column.id, []]));
  for (const card of cards) {
    const column = COLUMNS.find((c) => c.statuses.includes(card.status));
    if (column) columns.get(column.id)!.push(card);
  }
  for (const list of columns.values()) list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return columns;
}

const DAY = 24 * 60 * 60 * 1000;

/** R406: "aujourd'hui", "hier", "4 j": how long the card has been in its status. */
export function sinceLabel(updatedAt: string, now: Date): string {
  const days = Math.floor((now.getTime() - new Date(updatedAt).getTime()) / DAY);
  if (days <= 0) return "aujourd'hui";
  if (days === 1) return 'hier';
  return `${days} j`;
}
