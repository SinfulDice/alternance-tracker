import type { CSSProperties } from 'react';
import { STATUS_LABELS, type ApplicationStatus } from '../domain/statuses';

/** The colour of a status, as a CSS variable the stylesheet reads (`--status-color`). */
export function statusStyle(status: ApplicationStatus): CSSProperties {
  return { '--status-color': `var(--status-${status})` } as CSSProperties;
}

export function StatusPill({ status }: { status: ApplicationStatus }) {
  return (
    <span className="pill" style={statusStyle(status)}>
      {STATUS_LABELS[status]}
    </span>
  );
}
