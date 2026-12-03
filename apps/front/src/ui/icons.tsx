/**
 * The few icons of the front: inline SVG, 1.5px stroke, `currentColor`
 * (DESIGN.md). Always decorative (`aria-hidden`): the button next to them
 * carries the text or the `aria-label`.
 */
type Props = { size?: number };

function Stroke({ size = 20, children }: Props & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const PlusIcon = (props: Props) => (
  <Stroke {...props}>
    <path d="M12 5v14M5 12h14" />
  </Stroke>
);

export const CloseIcon = (props: Props) => (
  <Stroke {...props}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Stroke>
);

export const LogoutIcon = (props: Props) => (
  <Stroke {...props}>
    <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" />
  </Stroke>
);

export const UndoIcon = (props: Props) => (
  <Stroke {...props}>
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </Stroke>
);

/** The project's mark: the favicon's three kanban columns (R402). */
export function Logo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect x="6" y="7" width="5" height="18" rx="1.5" fill="var(--text)" />
      <rect x="13.5" y="7" width="5" height="11" rx="1.5" fill="var(--text)" />
      <rect x="21" y="7" width="5" height="15" rx="1.5" fill="var(--accent)" />
    </svg>
  );
}
