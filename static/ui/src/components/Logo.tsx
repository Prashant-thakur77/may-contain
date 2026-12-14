// The mark: a packet's CONTAINS box, one word struck through and rewritten.
import { token } from '@atlaskit/tokens';

export function LogoMark({ size = 32, title }: { size?: number; title?: string }) {
  const ink = token('color.text', '#172B4D');
  const red = token('color.icon.danger', '#C9372C');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} focusable="false">
      {title ? <title>{title}</title> : null}
      <rect x="3" y="4" width="26" height="24" rx="3" fill="none" stroke={ink} strokeWidth="2.2" />
      <rect x="6.5" y="8" width="19" height="3.6" rx="1" fill={ink} />
      <rect x="6.5" y="15.2" width="7" height="2.6" rx="1.3" fill={ink} opacity="0.55" />
      <rect x="15.5" y="15.2" width="10" height="2.6" rx="1.3" fill={ink} opacity="0.55" />
      <path d="M14.5 18.8l12-4.2" stroke={red} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M7 23.4c2.2-1.6 3.6-1.6 5.2 0s3 1.6 5 0 3.4-1.4 5 .2" fill="none" stroke={red} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** The full logo used in the global page header: mark plus wordmark. */
export function Logo({ tagline }: { tagline?: string }) {
  return (
    <span className="mc-brand">
      <LogoMark size={36} />
      <span className="mc-stack" style={{ gap: 0 }}>
        <span className="mc-brand__name">May Contain</span>
        {tagline ? <span className="mc-brand__tag">{tagline}</span> : null}
      </span>
    </span>
  );
}
