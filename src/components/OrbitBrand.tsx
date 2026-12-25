import React from 'react';
import { User as UserIcon } from 'lucide-react';
import { resolveMediaUrl } from '../lib/validation';

export function OrbitLogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="orbitLogoGrad" x1="4" y1="6" x2="32" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF7BB4" />
          <stop offset="100%" stopColor="#EC2678" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r="15.5" stroke="var(--accent-primary)" strokeWidth="1.4" strokeOpacity="0.28" />
      <ellipse
        cx="18"
        cy="18"
        rx="14"
        ry="7.2"
        transform="rotate(-24 18 18)"
        stroke="url(#orbitLogoGrad)"
        strokeWidth="1.9"
      />
      <circle cx="18" cy="18" r="4.6" fill="url(#orbitLogoGrad)" />
      <circle cx="29.5" cy="12.6" r="2.3" fill="#FF9BC4" />
    </svg>
  );
}

export function OrbitWordmark({
  size = 'md',
  showSwoosh = true,
}: {
  size?: 'sm' | 'md' | 'lg';
  showSwoosh?: boolean;
}) {
  const sizeClass =
    size === 'lg'
      ? 'text-4xl sm:text-5xl'
      : size === 'sm'
        ? 'text-xl'
        : 'text-[26px]';

  return (
    <span className="relative inline-flex items-baseline select-none">
      {showSwoosh && (
        <svg
          className="pointer-events-none absolute -top-2.5 -left-1 w-14 h-5 text-[var(--accent-soft)]"
          viewBox="0 0 64 20"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 15C18 4 40 2 58 8"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="26" cy="5.5" r="1.5" fill="var(--accent-soft)" />
        </svg>
      )}
      <span className={`font-display font-extrabold tracking-tight text-[var(--text-primary)] leading-none ${sizeClass}`}>
        orbit
      </span>
      <span className={`font-display font-extrabold text-[var(--accent-primary)] leading-none ${sizeClass}`}>
        .
      </span>
    </span>
  );
}

export function OrbitItCameraLogo({
  size = 34,
  animated = true,
}: {
  size?: number;
  animated?: boolean;
}) {
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const gradPrimary = `orbitItPrimary_${uid}`;
  const gradRingA = `orbitItRingA_${uid}`;
  const gradRingB = `orbitItRingB_${uid}`;
  const glowId = `orbitItGlow_${uid}`;
  const lensCore = `orbitItLens_${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="overflow-visible"
    >
      <defs>
        <linearGradient id={gradPrimary} x1="10" y1="12" x2="54" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF7EB6" />
          <stop offset="52%" stopColor="#F43F8E" />
          <stop offset="100%" stopColor="#B81D63" />
        </linearGradient>
        <linearGradient id={gradRingA} x1="4" y1="20" x2="60" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFB8D6" />
          <stop offset="50%" stopColor="#F43F8E" />
          <stop offset="100%" stopColor="#EC2678" stopOpacity="0.88" />
        </linearGradient>
        <linearGradient id={gradRingB} x1="58" y1="18" x2="6" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFD6E7" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#FF559F" />
          <stop offset="100%" stopColor="#D61E6D" stopOpacity="0.72" />
        </linearGradient>
        <radialGradient id={lensCore} cx="32" cy="33" r="11" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE4F0" />
          <stop offset="45%" stopColor="#F43F8E" />
          <stop offset="100%" stopColor="#140C12" />
        </radialGradient>
        <filter id={glowId} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.6" floodColor="#F43F8E" floodOpacity="0.4" />
        </filter>
      </defs>

      <circle cx="32" cy="32" r="22" fill="var(--accent-primary)" fillOpacity="0.14" />

      <g className={animated ? 'orbit-ring-spin' : undefined}>
        <g transform="rotate(-24 32 32)">
          <path
            d="M 5.5 32 A 26.5 9.5 0 0 1 58.5 32"
            stroke={`url(#${gradRingA})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeOpacity="0.55"
          />
        </g>
      </g>
      <g className={animated ? 'orbit-ring-spin-reverse' : undefined}>
        <g transform="rotate(28 32 32)">
          <path
            d="M 8.5 32 A 23.5 8.4 0 0 1 55.5 32"
            stroke={`url(#${gradRingB})`}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeOpacity="0.45"
          />
        </g>
      </g>

      <g filter={`url(#${glowId})`}>
        <path
          d="M25.2 21.5C25.9 19.7 27.1 19 29 19H35C36.9 19 38.1 19.7 38.8 21.5L40 23.5H24L25.2 21.5Z"
          fill={`url(#${gradPrimary})`}
        />
        <rect
          x="17"
          y="22.5"
          width="30"
          height="21.5"
          rx="7.5"
          fill={`url(#${gradPrimary})`}
        />
        <rect
          x="18"
          y="23.5"
          width="28"
          height="19.5"
          rx="6.5"
          stroke="#FFE0EE"
          strokeOpacity="0.42"
          strokeWidth="1"
        />
        <circle cx="42" cy="26.8" r="1.55" fill="#FFF7FA" />
        <circle cx="32" cy="33.5" r="7.4" fill="#0B0B10" stroke="#FFD6E7" strokeWidth="1.7" />
        <circle cx="32" cy="33.5" r="5.1" fill={`url(#${lensCore})`} />
        <circle cx="32" cy="33.5" r="2.3" fill="#0B0B10" />
        <circle cx="29.8" cy="31.3" r="1.15" fill="#FFFFFF" fillOpacity="0.92" />
        <circle cx="34.1" cy="35.3" r="0.65" fill="#FFB8D6" fillOpacity="0.8" />
      </g>

      <g className={animated ? 'orbit-ring-spin' : undefined}>
        <g transform="rotate(-24 32 32)">
          <path
            d="M 58.5 32 A 26.5 9.5 0 0 1 5.5 32"
            stroke={`url(#${gradRingA})`}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="57.2" cy="34.3" r="2.6" fill="#FFB8D6" stroke="var(--accent-primary)" strokeWidth="1" />
        </g>
      </g>
      <g className={animated ? 'orbit-ring-spin-reverse' : undefined}>
        <g transform="rotate(28 32 32)">
          <path
            d="M 55.5 32 A 23.5 8.4 0 0 1 8.5 32"
            stroke={`url(#${gradRingB})`}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeOpacity="0.9"
          />
          <circle cx="10.2" cy="34.2" r="1.8" fill="#FF7EB6" />
        </g>
      </g>
    </svg>
  );
}

interface OrbitAvatarProps {
  src?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  hasStoryRing?: boolean;
  orbitRing?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
};

export function OrbitAvatar({
  src,
  name = '',
  size = 'md',
  hasStoryRing = false,
  orbitRing = true,
  className = '',
}: OrbitAvatarProps) {
  const resolvedSrc = resolveMediaUrl(src || '');
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  const showImg = Boolean(resolvedSrc) && !imgFailed;

  const ringClass = hasStoryRing
    ? 'ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--bg-primary)]'
    : orbitRing
      ? 'ring-2 ring-[var(--accent-border)] ring-offset-2 ring-offset-[var(--bg-primary)]'
      : 'border border-[var(--border-color)]';

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 bg-[var(--bg-card-elevated)] text-[var(--text-secondary)] overflow-hidden ${SIZE_CLASSES[size]} ${ringClass} ${className}`}
    >
      {showImg ? (
        <img
          src={resolvedSrc}
          alt={name ? `${name} avatar` : 'User avatar'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <UserIcon
          className={
            size === 'xl'
              ? 'w-9 h-9 text-[var(--accent-soft)]'
              : size === 'lg'
                ? 'w-6 h-6 text-[var(--accent-soft)]'
                : 'w-4 h-4 text-[var(--accent-soft)]'
          }
          strokeWidth={1.75}
        />
      )}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  illustration?: 'feed' | 'circles' | 'orbit';
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl shadow-[0_16px_40px_-16px_rgba(0,0,0,0.75)]">
      <div className="w-16 h-16 mb-5 rounded-full bg-[var(--accent-tint)] border border-[var(--accent-border)] flex items-center justify-center">
        <OrbitLogoMark size={32} />
      </div>
      <h3 className="font-display text-lg font-semibold text-[var(--text-primary)] text-balance">{title}</h3>
      <p className="mt-1.5 text-sm text-[var(--text-secondary)] max-w-sm leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
