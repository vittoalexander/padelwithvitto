import type { ReactNode } from 'react';
import { PRESET_GROUPS, describeFormat, formatCode, groupOf, normalizeRules, rulesOf, type FormatRules } from '../lib/formats';
import { Segmented } from './ui';

const DASH = '\u2013';
const tie = (n: number) => `${n}${DASH}${n}`;

/**
 * Format choice in two taps (group, then preset), the rules in plain words, and "Change the rules"
 * for anything else: games per set, win by 2, where the tiebreak starts, its length, and
 * sudden death or win by 2 for every tiebreak.
 */
export function FormatPicker({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const rules = rulesOf(value);
  const group = groupOf(value);
  const presets = PRESET_GROUPS.find((g) => g.id === group)!.presets;
  const set = (patch: Partial<FormatRules>) => onChange(formatCode(normalizeRules({ ...rules, ...patch })));

  const row = (label: string, control: ReactNode) => (
    <div className="stack fp-row">
      <span className="field-label">{label}</span>
      {control}
    </div>
  );
  const suddenRow = (to: number, sudden: boolean, key: 'tbSudden' | 'stbSudden', what: string) =>
    row(
      `${what}: at ${tie(to - 1)}`,
      <Segmented
        ariaLabel={`${what} at ${tie(to - 1)}`}
        value={sudden ? 'sd' : 'w2'}
        options={[
          { id: 'w2', label: 'Win by 2' },
          { id: 'sd', label: 'Sudden death', sub: 'next point wins' },
        ]}
        onChange={(v) => set({ [key]: v === 'sd' })}
      />,
    );

  let custom: ReactNode = null;
  if (rules.kind === 'sets') {
    const g = rules.games;
    const tbOptions = [
      { id: 'none', label: 'None' },
      { id: String(g - 1), label: `At ${tie(g - 1)}` },
      ...(rules.winBy2 ? [{ id: String(g), label: `At ${tie(g)}` }] : []),
    ].filter((o) => o.id === 'none' || Number(o.id) >= 1);
    custom = (
      <>
        {row(
          'Sets',
          <Segmented
            ariaLabel="Sets"
            value={rules.bestOf}
            options={[
              { id: 1, label: 'One set / race' },
              { id: 3, label: 'Best of 3' },
            ]}
            onChange={(v) => set({ bestOf: v as 1 | 3 })}
          />,
        )}
        {row(
          'Games to win a set',
          <Segmented ariaLabel="Games to win a set" value={g} options={[3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ id: n, label: String(n) }))} onChange={(v) => set({ games: v })} />,
        )}
        {row(
          'Lead needed',
          <Segmented
            ariaLabel="Lead needed"
            value={rules.winBy2 ? 'w2' : 'race'}
            options={[
              { id: 'w2', label: 'Win by 2 games' },
              { id: 'race', label: 'First to the number', sub: 'a race' },
            ]}
            onChange={(v) => set({ winBy2: v === 'w2', tbAt: rules.tbAt == null ? null : v === 'w2' ? g : g - 1 })}
          />,
        )}
        {row(
          'Set tiebreak',
          <Segmented ariaLabel="Set tiebreak" value={rules.tbAt == null ? 'none' : String(rules.tbAt)} options={tbOptions} onChange={(v) => set({ tbAt: v === 'none' ? null : Number(v) })} />,
        )}
        {rules.tbAt != null && (
          <>
            {row(
              'Tiebreak to',
              <Segmented
                ariaLabel="Tiebreak to"
                value={rules.tbTo}
                options={[5, 7, 10].map((n) => ({ id: n, label: `${n} points` }))}
                onChange={(v) => set({ tbTo: v, tbSudden: v === 5 ? true : rules.tbTo === 5 ? false : rules.tbSudden })}
              />,
            )}
            {suddenRow(rules.tbTo, rules.tbSudden, 'tbSudden', 'Tiebreak')}
          </>
        )}
        {rules.bestOf === 3 &&
          row(
            'Third set',
            <Segmented
              ariaLabel="Third set"
              value={rules.decider}
              options={[
                { id: 'set', label: 'A full set' },
                { id: 'stb', label: 'Super tiebreak' },
              ]}
              onChange={(v) => set({ decider: v })}
            />,
          )}
        {rules.bestOf === 3 && rules.decider === 'stb' && (
          <>
            {row(
              'Super tiebreak to',
              <Segmented ariaLabel="Super tiebreak to" value={rules.stbTo} options={[7, 10, 15].map((n) => ({ id: n, label: `${n} points` }))} onChange={(v) => set({ stbTo: v })} />,
            )}
            {suddenRow(rules.stbTo, rules.stbSudden, 'stbSudden', 'Super tiebreak')}
          </>
        )}
      </>
    );
  } else if (rules.kind === 'tiebreak') {
    custom = (
      <>
        {row(
          'Tiebreak to',
          <Segmented ariaLabel="Tiebreak to" value={rules.stbTo} options={[7, 10, 15].map((n) => ({ id: n, label: `${n} points` }))} onChange={(v) => set({ stbTo: v })} />,
        )}
        {suddenRow(rules.stbTo, rules.stbSudden, 'stbSudden', 'Tiebreak')}
      </>
    );
  } else if (rules.kind === 'points') {
    custom = row(
      'Serve changes every',
      <Segmented ariaLabel="Serve changes every" value={rules.serveEvery} options={[1, 2, 4, 6].map((n) => ({ id: n, label: `${n} point${n > 1 ? 's' : ''}` }))} onChange={(v) => set({ serveEvery: v })} />,
    );
  }

  return (
    <div className="format-picker" data-testid="format-picker">
      <Segmented
        ariaLabel="Format type"
        value={group}
        options={PRESET_GROUPS.map((g) => ({ id: g.id, label: g.label }))}
        onChange={(v) => v !== group && onChange(PRESET_GROUPS.find((g) => g.id === v)!.presets[0].code)}
      />
      <Segmented ariaLabel="Format" value={presets.some((p) => p.code === value) ? value : null} options={presets.map((p) => ({ id: p.code, label: p.label }))} onChange={onChange} />
      <p className="strip fp-rules" data-testid="format-rules">
        {describeFormat(value)}
      </p>
      {custom && (
        <details className="more fp-custom" data-testid="format-custom">
          <summary>Change the rules</summary>
          <div className="fp-grid">{custom}</div>
        </details>
      )}
    </div>
  );
}
