import { LEVELS, LEVEL_INFO, LEVEL_TONE } from '../lib/catalog';

/**
 * Match level 1-7 as a slider: the description under it follows the thumb as you slide.
 * Level is required, so until the coach touches it the slider shows "not picked" (value null).
 */
export function LevelSlider({ value, onChange }: { value: number | null; onChange: (level: number) => void }) {
  const shown = value ?? 4;
  const info = value ? LEVEL_INFO[value] : null;
  const pick = (v: string) => onChange(Number(v));
  return (
    <div className={`level-slider ${value ? '' : 'unset'}`} style={{ ['--lv' as string]: `${((shown - 1) / 6) * 100}%`, ['--lv-c' as string]: LEVEL_TONE[shown].bg }}>
      <input
        type="range"
        min={1}
        max={7}
        step={1}
        value={shown}
        aria-label="Level"
        aria-valuetext={info ? `Level ${value}: ${info.name}` : 'Not picked'}
        onChange={(e) => pick(e.target.value)}
        // A tap on the thumb where it already sits still picks that level.
        onClick={(e) => pick((e.target as HTMLInputElement).value)}
        onKeyUp={(e) => pick((e.target as HTMLInputElement).value)}
        data-testid="level-slider"
      />
      <div className="ls-ticks" aria-hidden="true">
        {LEVELS.map((l) => (
          <button type="button" tabIndex={-1} key={l} className={value === l ? 'on' : ''} onClick={() => onChange(l)}>
            <b>{l}</b>
            <small>{LEVEL_INFO[l].name}</small>
          </button>
        ))}
      </div>
      <div className="ls-desc" data-testid="level-help" aria-live="polite">
        {info ? (
          <>
            <b>
              Level {value} · {info.name}
            </b>{' '}
            (Playtomic {info.range}). {info.desc}
          </>
        ) : (
          "Slide or tap to pick: the 4 players' average Playtomic level, rounded (3.6 → level 4)."
        )}
      </div>
    </div>
  );
}
