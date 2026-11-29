import { useState } from 'react';
import { dataOf, ok, type Run } from '../ui';

export type CompanyName = { id: string; name: string };

/**
 * A `<select name={name}>` of my companies, so that no uuid has to be typed.
 * The list is loaded on demand (`GET /companies?limit=100`, the largest page,
 * SPEC R40): the call shows in "Dernière réponse" like any other.
 */
export function CompanyPicker({
  run,
  name = 'companyId',
  empty = '(choisir)',
  onChange,
  onLoaded,
}: {
  run: Run;
  name?: string;
  empty?: string;
  onChange?: (companyId: string) => void;
  /** Receives the loaded list, to show names instead of ids. */
  onLoaded?: (companies: CompanyName[]) => void;
}) {
  const [companies, setCompanies] = useState<CompanyName[]>([]);

  async function load() {
    const call = await run('GET', '/companies?limit=100');
    if (!ok(call)) return;
    const loaded = dataOf<CompanyName[]>(call);
    setCompanies(loaded);
    onLoaded?.(loaded);
  }

  return (
    <span className="picker">
      <select name={name} defaultValue="" onChange={(event) => onChange?.(event.target.value)}>
        <option value="">{companies.length ? empty : '(charger la liste →)'}</option>
        {companies.map((company) => (
          <option key={company.id} value={company.id}>
            {company.name}
          </option>
        ))}
      </select>{' '}
      <button type="button" onClick={() => void load()}>
        Charger les entreprises
      </button>
    </span>
  );
}
