import { CATEGORY_TONE, LEVEL_INFO, LEVEL_TONE, TYPE_TONE, typeLabel, type Tone } from '../lib/catalog';
import type { Category, MatchRow, MatchType } from '../lib/types';

const toneStyle = (t: Tone | undefined) => (t ? { color: t.fg, background: t.bg } : undefined);

export function TypePill({ type }: { type: MatchType }) {
  return (
    <span className="pill tone" style={toneStyle(TYPE_TONE[type])} data-testid="type-pill">
      {typeLabel(type)}
    </span>
  );
}

export function CategoryPill({ category }: { category: Category }) {
  return (
    <span className="pill tone" style={toneStyle(CATEGORY_TONE[category])} data-testid="category-pill">
      {category}
    </span>
  );
}

export function LevelPill({ level, long = false }: { level: number; long?: boolean }) {
  const info = LEVEL_INFO[level];
  return (
    <span className="pill tone" style={toneStyle(LEVEL_TONE[level])} title={info ? `Level ${level}: ${info.name} (Playtomic ${info.range})` : undefined} data-testid="level-pill">
      L{level}
      {long && info ? ` · ${info.name}` : ''}
    </span>
  );
}

/** Type, category and level of a match as three coloured pills. */
export function MatchTags({ m, long = false }: { m: Pick<MatchRow, 'type' | 'category' | 'level'>; long?: boolean }) {
  return (
    <span className="match-tags">
      <TypePill type={m.type} />
      <CategoryPill category={m.category} />
      <LevelPill level={m.level} long={long} />
    </span>
  );
}

/** Small solid colour dot for a segmented option. */
export function ToneDot({ color }: { color: string | undefined }) {
  if (!color) return null;
  return <i className="tone-dot" style={{ background: color }} aria-hidden="true" />;
}
