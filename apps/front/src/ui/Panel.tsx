import { useEffect, useRef, type ReactNode } from 'react';
import { CloseIcon } from './icons';

/**
 * The side panel (SPEC R410, R413, R414): on the right on a computer, the
 * whole screen on a phone. `Escape` or a click outside closes it. Focus goes
 * to its title when it opens, and back where it was when it closes.
 */
export function Panel({
  title,
  aside,
  onClose,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // A ref: the parent gives a new `onClose` at each render, the effect must run once.
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    heading.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, []);

  return (
    <>
      <div className="panel-backdrop" onClick={onClose} />
      <aside className="panel" aria-labelledby="panel-title">
        <div className="panel-head">
          <h2 id="panel-title" ref={heading} tabIndex={-1}>
            {title}
          </h2>
          {aside}
          <button className="button icon quiet" onClick={onClose} aria-label="Fermer">
            <CloseIcon />
          </button>
        </div>
        {children}
      </aside>
    </>
  );
}
