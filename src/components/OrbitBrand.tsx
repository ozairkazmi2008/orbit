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
