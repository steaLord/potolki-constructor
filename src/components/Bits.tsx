import type { CeilingType, FabricType } from '../types';

export function CeilingIcon({ type, size = 88 }: { type: CeilingType; size?: number }) {
  const ink = '#2B3540';
  const amber = '#E9A53A';
  return (
    <svg width={size} height={(size * 60) / 88} viewBox="0 0 88 60" aria-hidden="true">
      <rect x="7" y="7" width="74" height="46" rx="7" fill="#F8F5EF" stroke={ink} strokeWidth="3" />
      {type === 'single' && (
        <>
          <circle cx="28" cy="22" r="4.2" fill="#fff" stroke={ink} strokeWidth="1.8" />
          <circle cx="28" cy="22" r="1.7" fill={amber} />
          <circle cx="60" cy="22" r="4.2" fill="#fff" stroke={ink} strokeWidth="1.8" />
          <circle cx="60" cy="22" r="1.7" fill={amber} />
          <circle cx="44" cy="38" r="4.2" fill="#fff" stroke={ink} strokeWidth="1.8" />
          <circle cx="44" cy="38" r="1.7" fill={amber} />
        </>
      )}
      {type === 'two-level' && (
        <>
          <rect x="19" y="15" width="50" height="30" rx="4" fill="#FFFFFF" stroke={amber} strokeWidth="2.4" />
          <rect x="19" y="15" width="50" height="30" rx="4" fill="none" stroke={amber} strokeWidth="7" opacity="0.22" />
          <circle cx="34" cy="24" r="2.6" fill={amber} />
          <circle cx="54" cy="24" r="2.6" fill={amber} />
        </>
      )}
      {type === 'niche' && (
        <>
          <rect x="24" y="18" width="40" height="24" rx="4" fill="#FFF3DC" stroke={amber} strokeWidth="2.2" />
          <rect x="24" y="18" width="40" height="24" rx="4" fill="none" stroke={amber} strokeWidth="7" opacity="0.22" />
        </>
      )}
      {type === 'light-line' && (
        <>
          <rect x="17" y="14" width="54" height="32" rx="3" fill="none" stroke={amber} strokeWidth="8" opacity="0.24" />
          <rect x="17" y="14" width="54" height="32" rx="3" fill="none" stroke={amber} strokeWidth="2.6" />
        </>
      )}
    </svg>
  );
}

export function FabricSwatch({ fabric }: { fabric: FabricType }) {
  return (
    <span className={`swatch swatch--${fabric}`} aria-hidden="true">
      <span className="swatch__shine" />
    </span>
  );
}
