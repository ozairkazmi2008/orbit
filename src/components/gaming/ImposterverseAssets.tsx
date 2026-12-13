import React from 'react';
import { SUIT_COLORS, type GameRole } from '../../../shared/imposterverse';

export function ImposterverseLogo({ size = 44 }: { size?: number }) {
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const grad = `impLogoGrad_${uid}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={grad} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="55%" stopColor="#E14D5F" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill="#161B22" stroke={`url(#${grad})`} strokeWidth="2.5" />
      <ellipse
        cx="32"
        cy="34"
        rx="25"
        ry="9"
        transform="rotate(-22 32 34)"
        stroke="#F59E0B"
        strokeOpacity="0.65"
        strokeWidth="2"
      />
      {/* Astronaut Silhouette */}
      <path
        d="M21 48V31C21 21 25.5 16 32 16C38.5 16 43 21 43 31V48H35.5V41H28.5V48H21Z"
        fill={`url(#${grad})`}
      />
      {/* Visor */}
      <rect x="25" y="23" width="15" height="9.5" rx="4.75" fill="#FEF3C7" />
      <path d="M27.5 25.5H33.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function CrewSuitSprite({
  suitColorId,
  alive = true,
  size = 42,
  facing = 'right',
  isSelf = false,
}: {
  suitColorId: string;
  alive?: boolean;
  size?: number;
  facing?: 'left' | 'right';
  isSelf?: boolean;
}) {
  const color = SUIT_COLORS.find((c) => c.id === suitColorId) || SUIT_COLORS[0];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{
        transform: facing === 'left' ? 'scaleX(-1)' : undefined,
        opacity: alive ? 1 : 0.45,
      }}
      aria-hidden="true"
    >
      {/* Ground shadow */}
      <ellipse cx="24" cy="43" rx="12" ry="3.5" fill="#000000" fillOpacity={alive ? 0.35 : 0.18} />
      {isSelf && (
        <ellipse
          cx="24"
          cy="43"
          rx="15"
          ry="4.8"
          stroke="#F59E0B"
          strokeWidth="1.6"
          strokeDasharray="4 3"
        />
      )}
      {/* Oxygen backpack */}
      <rect
        x="9"
        y="17"
        width="7"
        height="17"
        rx="3.5"
        fill={color.shadeHex}
        stroke="#0E1117"
        strokeWidth="1.8"
      />
      {/* Torso + legs */}
      {alive ? (
        <path
          d="M15 38V19C15 12 19 8.5 25 8.5C31 8.5 35 12 35 19V38H28.5V32.5H21.5V38H15Z"
          fill={color.bodyHex}
          stroke="#0E1117"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ) : (
        /* Translucent floating ghost silhouette for eliminated spectators */
        <path
          d="M15 36V19C15 12 19 8.5 25 8.5C31 8.5 35 12 35 19V36L31 33L27 36L23 33L19 36L15 36Z"
          fill={color.bodyHex}
          fillOpacity="0.6"
          stroke="#94A3B8"
          strokeWidth="1.8"
          strokeDasharray="3 2"
        />
      )}
      {/* Helmet Visor */}
      <rect
        x="21"
        y="14"
        width="14"
        height="8.5"
        rx="4.25"
        fill={color.visorHex}
        stroke="#0E1117"
        strokeWidth="1.7"
      />
      <path d="M24 16.3H30" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function getRoleMeta(role: GameRole | null): {
  label: string;
  accentHex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  objective: string;
} {
  switch (role) {
    case 'imposter':
      return {
        label: 'IMPOSTER',
        accentHex: '#EF4444',
        bgClass: 'bg-red-500/15',
        textClass: 'text-red-400',
        borderClass: 'border-red-500/40',
        objective: 'Sabotage station systems, deceive the crew, and eliminate targets without being voted out.',
      };
    case 'detective':
      return {
        label: 'DETECTIVE',
        accentHex: '#38BDF8',
        bgClass: 'bg-sky-500/15',
        textClass: 'text-sky-300',
        borderClass: 'border-sky-500/40',
        objective: 'Complete station tasks and secretly scan one suspect per round to uncover Imposters.',
      };
    case 'doctor':
      return {
        label: 'DOCTOR',
        accentHex: '#14B8A6',
        bgClass: 'bg-teal-500/15',
        textClass: 'text-teal-300',
        borderClass: 'border-teal-500/40',
        objective: 'Complete tasks and deploy a protective medical shield on one player each round.',
      };
    default:
      return {
        label: 'CREWMATE',
        accentHex: '#F59E0B',
        bgClass: 'bg-amber-500/15',
        textClass: 'text-amber-300',
        borderClass: 'border-amber-500/40',
        objective: 'Complete all assigned tasks across Orbit Station 01 and identify the Imposter.',
      };
  }
}

let audioCtx: AudioContext | null = null;
let soundMuted = false;

export function isGameSoundMuted(): boolean {
  return soundMuted;
}

export function setGameSoundMuted(muted: boolean): void {
  soundMuted = muted;
}

export function playGameSfx(
  kind: 'click' | 'start' | 'task' | 'alarm' | 'vote' | 'eliminate' | 'victory' | 'defeat'
): void {
  if (soundMuted || typeof window === 'undefined') return;
  try {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    if (!audioCtx) audioCtx = new AudioContextCtor();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const playTone = (freq: number, dur: number, offset: number, type: OscillatorType, gainVal = 0.08) => {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(gainVal, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur);
    };

    switch (kind) {
      case 'click':
        playTone(540, 0.06, 0, 'sine', 0.05);
        break;
      case 'start':
        playTone(330, 0.14, 0, 'triangle', 0.09);
        playTone(440, 0.16, 0.1, 'triangle', 0.09);
        playTone(660, 0.28, 0.2, 'triangle', 0.1);
        break;
      case 'task':
        playTone(523.25, 0.12, 0, 'sine', 0.09);
        playTone(659.25, 0.12, 0.09, 'sine', 0.09);
        playTone(783.99, 0.24, 0.18, 'sine', 0.1);
        break;
      case 'alarm':
        playTone(620, 0.18, 0, 'sawtooth', 0.07);
        playTone(440, 0.22, 0.18, 'sawtooth', 0.07);
        break;
      case 'vote':
        playTone(480, 0.09, 0, 'triangle', 0.07);
        playTone(640, 0.14, 0.07, 'triangle', 0.07);
        break;
      case 'eliminate':
        playTone(210, 0.18, 0, 'sawtooth', 0.09);
        playTone(130, 0.35, 0.12, 'sawtooth', 0.09);
        break;
      case 'victory':
        playTone(523.25, 0.14, 0, 'triangle', 0.09);
        playTone(659.25, 0.14, 0.12, 'triangle', 0.09);
        playTone(783.99, 0.14, 0.24, 'triangle', 0.09);
        playTone(1046.5, 0.4, 0.36, 'triangle', 0.1);
        break;
      case 'defeat':
        playTone(392, 0.2, 0, 'sawtooth', 0.07);
        playTone(349.23, 0.2, 0.18, 'sawtooth', 0.07);
        playTone(261.63, 0.45, 0.36, 'sawtooth', 0.07);
        break;
    }
  } catch {
    // Ignore browser audio autoplay restrictions cleanly
  }
}
