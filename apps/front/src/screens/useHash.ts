import { useEffect, useState } from 'react';

/**
 * The address after `#` (SPEC R410): `#/applications/<id>` opens a card,
 * `#/new` the form. The browser's back button closes them.
 */
export function useHash(): string {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return hash;
}

export function go(hash: string): void {
  window.location.hash = hash;
}
