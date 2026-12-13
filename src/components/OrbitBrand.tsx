import React from 'react';
import { User as UserIcon } from 'lucide-react';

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
      <circle cx="18" cy="18" r="15.5" stroke="#D85465" strokeWidth="1.5" strokeOpacity="0.26" />
      <ellipse
        cx="18"
        cy="18"
        rx="14"
        ry="7.2"
        transform="rotate(-24 18 18)"
        stroke="#D85465"
        strokeWidth="1.8"
      />
      <circle cx="18" cy="18" r="4.6" fill="#D85465" />
      <circle cx="29.5" cy="12.6" r="2.3" fill="#F29F89" />
    </svg>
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
          <stop offset="0%" stopColor="#F59B8C" />
          <stop offset="52%" stopColor="#D85465" />
          <stop offset="100%" stopColor="#AC3446" />
        </linearGradient>
        <linearGradient id={gradRingA} x1="4" y1="20" x2="60" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBC3B6" />
          <stop offset="50%" stopColor="#D85465" />
          <stop offset="100%" stopColor="#C24253" stopOpacity="0.88" />
        </linearGradient>
        <linearGradient id={gradRingB} x1="58" y1="18" x2="6" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE0D6" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#E86F7E" />
          <stop offset="100%" stopColor="#C24253" stopOpacity="0.72" />
        </linearGradient>
        <radialGradient id={lensCore} cx="32" cy="33" r="11" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE5DE" />
          <stop offset="45%" stopColor="#D85465" />
          <stop offset="100%" stopColor="#2B161B" />
        </radialGradient>
        <filter id={glowId} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.4" floodColor="#D85465" floodOpacity="0.32" />
        </filter>
      </defs>

      {/* Subtle ambient halo behind the planetary camera */}
      <circle cx="32" cy="32" r="22" fill="#E86F7E" fillOpacity="0.11" />

      {/* BACK LAYER: Rear half of tilted elliptical orbital rings (behind camera core) */}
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

      {/* CENTER PLANET REPLACEMENT: Sculpted Camera Body & Lens */}
      <g filter={`url(#${glowId})`}>
        {/* Camera top prism / viewfinder bump */}
        <path
          d="M25.2 21.5C25.9 19.7 27.1 19 29 19H35C36.9 19 38.1 19.7 38.8 21.5L40 23.5H24L25.2 21.5Z"
          fill={`url(#${gradPrimary})`}
        />
        {/* Sculpted camera chassis */}
        <rect
          x="17"
          y="22.5"
          width="30"
          height="21.5"
          rx="7.5"
          fill={`url(#${gradPrimary})`}
        />
        {/* Recessed specular edge */}
        <rect
          x="18"
          y="23.5"
          width="28"
          height="19.5"
          rx="6.5"
          stroke="#FFE5DE"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        {/* Camera flash node */}
        <circle cx="42" cy="26.8" r="1.55" fill="#FFF7F5" />
        {/* Planetary Camera Lens Ring */}
        <circle cx="32" cy="33.5" r="7.4" fill="#1B1718" stroke="#FFE0D6" strokeWidth="1.7" />
        <circle cx="32" cy="33.5" r="5.1" fill={`url(#${lensCore})`} />
        <circle cx="32" cy="33.5" r="2.3" fill="#1B1718" />
        {/* Specular lens glints */}
        <circle cx="29.8" cy="31.3" r="1.15" fill="#FFFFFF" fillOpacity="0.92" />
        <circle cx="34.1" cy="35.3" r="0.65" fill="#FBC3B6" fillOpacity="0.8" />
      </g>

      {/* FRONT LAYER: Foreground arcs crossing in front of the camera core for 3D orbital depth */}
      <g className={animated ? 'orbit-ring-spin' : undefined}>
        <g transform="rotate(-24 32 32)">
          <path
            d="M 58.5 32 A 26.5 9.5 0 0 1 5.5 32"
            stroke={`url(#${gradRingA})`}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="57.2" cy="34.3" r="2.6" fill="#FBC3B6" stroke="#D85465" strokeWidth="1" />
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
          <circle cx="10.2" cy="34.2" r="1.8" fill="#F59B8C" />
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
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const showImg = Boolean(src) && !imgFailed;

  const ringClass = hasStoryRing
    ? 'ring-2 ring-[#D85465] ring-offset-2 ring-offset-[#FFFDFB]'
    : orbitRing
      ? 'ring-1 ring-[#D85465]/22 ring-offset-2 ring-offset-[#FFFDFB]'
      : 'border border-[#EDE1E3]';

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 bg-[#FDF5F6] text-[#6E6265] overflow-hidden ${SIZE_CLASSES[size]} ${ringClass} ${className}`}
    >
      {showImg ? (
        <img
          src={src}
          alt={name ? `${name} avatar` : 'User avatar'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <UserIcon
          className={
            size === 'xl'
              ? 'w-9 h-9 text-[#D85465]/55'
              : size === 'lg'
                ? 'w-6 h-6 text-[#D85465]/55'
                : 'w-4 h-4 text-[#D85465]/55'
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

const ILLUSTRATION_PATHS: Record<string, string> = {
  feed: '/src/assets/images/orbit_empty_feed_1796900551685.jpg',
  circles: '/src/assets/images/orbit_empty_circles_1796900552483.jpg',
};

export function EmptyState({ title, description, illustration, action }: EmptyStateProps) {
  const [imgError, setImgError] = React.useState(false);
  const src = illustration && ILLUSTRATION_PATHS[illustration];

  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 bg-white border border-[#EDE1E3] rounded-2xl shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
      {src && !imgError ? (
        <div className="w-44 h-32 mb-5 rounded-xl overflow-hidden border border-[#EDE1E3] bg-[#FDF5F6]">
          <img
            src={src}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        </div>
      ) : (
        <div className="w-16 h-16 mb-5 rounded-full bg-[#FCEAEA] flex items-center justify-center">
          <OrbitLogoMark size={32} />
        </div>
      )}
      <h3 className="font-display text-lg font-semibold text-[#1B1718] text-balance">{title}</h3>
      <p className="mt-1.5 text-sm text-[#6E6265] max-w-sm leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
