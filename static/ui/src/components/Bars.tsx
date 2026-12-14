// Small labelled horizontal bars: no chart library, every number printed next to its bar.
export interface Bar {
  label: string;
  value: number;
  display: string;
  ours?: boolean;
}

export function Bars({ bars, max, title }: { bars: Bar[]; max: number; title: string }) {
  const m = max > 0 ? max : Math.max(1, ...bars.map((b) => b.value));
  return (
    <div className="mc-bars" role="group" aria-label={title}>
      {bars.map((b) => {
        const w = Math.max(0, Math.min(100, (b.value / m) * 100));
        return (
          <div className="mc-bar" key={b.label}>
            <span>{b.label}</span>
            <svg viewBox="0 0 100 14" preserveAspectRatio="none" role="img" aria-label={`${b.label}: ${b.display}`}>
              <rect className="mc-bar__track" x="0" y="0" width="100" height="14" rx="2" />
              <rect className={b.ours ? 'mc-bar__fill mc-bar__fill--ours' : 'mc-bar__fill'} x="0" y="0" width={w} height="14" rx="2" />
            </svg>
            <span className="mc-bar__val" aria-hidden="true">
              {b.display}
            </span>
          </div>
        );
      })}
    </div>
  );
}
