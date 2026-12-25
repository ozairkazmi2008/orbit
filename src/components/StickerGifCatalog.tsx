import React from 'react';
import { getGifById, getStickerById, type OrbitGifItem, type OrbitStickerItem } from '../lib/stickersAndGifs';

function StickerSvgArtwork({ sticker }: { sticker: OrbitStickerItem }) {
  const accent = sticker.accent;
  switch (sticker.id) {
    case 'cosmic_launch':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16" aria-hidden="true">
          <circle cx="40" cy="40" r="34" fill="white" opacity="0.7" />
          <path d="M40 12c10 10 14 24 12 38H28c-2-14 2-28 12-38z" fill={accent} />
          <circle cx="40" cy="34" r="6" fill="#FFFFFF" />
          <path d="M28 42l-8 10 10-2zM52 42l8 10-10-2z" fill="#A855F7" />
          <path d="M34 52c2 8 6 14 6 14s4-6 6-14H34z" fill="#F97316" />
        </svg>
      );
    case 'cosmic_planet':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16" aria-hidden="true">
          <circle cx="40" cy="40" r="20" fill={accent} />
          <ellipse
            cx="40"
            cy="40"
            rx="34"
            ry="11"
            fill="none"
            stroke="#A855F7"
            strokeWidth="4.5"
            transform="rotate(-18 40 40)"
          />
          <circle cx="20" cy="20" r="3" fill="#F59E0B" />
          <circle cx="63" cy="24" r="2.5" fill={accent} />
        </svg>
      );
    case 'cosmic_star':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16" aria-hidden="true">
          <path
            d="M40 10l8.5 18.5L68 31l-14 14 3.5 20L40 55.5 22.5 65 26 45 12 31l19.5-2.5z"
            fill={accent}
          />
          <circle cx="34" cy="36" r="2.5" fill="#17151D" />
          <circle cx="46" cy="36" r="2.5" fill="#17151D" />
          <path d="M35 44c3 3 7 3 10 0" stroke="#17151D" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'cosmic_ufo':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16" aria-hidden="true">
          <path d="M26 46l-10 22h48L54 46z" fill={accent} opacity="0.22" />
          <path d="M26 32a14 14 0 0128 0z" fill="#A7F3D0" stroke={accent} strokeWidth="2.5" />
          <ellipse cx="40" cy="37" rx="26" ry="9" fill={accent} />
          <circle cx="26" cy="37" r="2.5" fill="#FFF" />
          <circle cx="40" cy="38" r="2.5" fill="#FFF" />
          <circle cx="54" cy="37" r="2.5" fill="#FFF" />
        </svg>
      );
    case 'react_love':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16" aria-hidden="true">
          <path
            d="M40 65S14 48 14 29c0-9 7-15 15-15 5 0 9 3 11 7 2-4 6-7 11-7 8 0 15 6 15 15 0 19-26 36-26 36z"
            fill={accent}
          />
          <circle cx="28" cy="25" r="4" fill="#FFFFFF" opacity="0.45" />
        </svg>
      );
    case 'react_100':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16" aria-hidden="true">
          <text x="40" y="45" textAnchor="middle" fontSize="30" fontWeight="900" fill={accent}>
            100
          </text>
          <path d="M16 54h48M20 62h40" stroke={accent} strokeWidth="5" strokeLinecap="round" />
        </svg>
      );
    default: {
      const emojiMap: Record<string, string> = {
        react_lol: '🤣',
        react_fire: '🔥',
        cel_party: '🎉',
        cel_trophy: '🏆',
        cel_sparkles: '✨',
        cel_clap: '👏',
        mood_coffee: '☕',
        mood_chill: '🌙',
        mood_focus: '🎧',
        mood_wave: '👋',
      };
      return (
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center text-4xl shadow-xs bg-white/85"
          aria-hidden="true"
        >
          {emojiMap[sticker.id] || '✨'}
        </div>
      );
    }
  }
}

export function OrbitStickerBubble({ stickerId }: { stickerId?: string }) {
  const sticker = getStickerById(stickerId);
  if (!sticker) {
    return (
      <div className="px-4 py-3 rounded-2xl bg-[var(--accent-tint)] text-[var(--accent-soft)] text-xs font-semibold">
        ✨ Sticker
      </div>
    );
  }
  return (
    <div
      className="inline-flex flex-col items-center gap-1.5 px-4 py-3 rounded-2xl border border-[var(--border-strong)] shadow-xs select-none"
      style={{ backgroundColor: sticker.bg }}
    >
      <StickerSvgArtwork sticker={sticker} />
      <span
        className="text-[10px] font-extrabold tracking-wider uppercase"
        style={{ color: sticker.accent }}
      >
        {sticker.tagline}
      </span>
    </div>
  );
}

export function OrbitStickerPreviewTile({
  sticker,
  onSelect,
}: {
  sticker: OrbitStickerItem;
  onSelect: (sticker: OrbitStickerItem) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(sticker)}
      className="p-2 rounded-xl border border-[var(--border-strong)] hover:border-[var(--accent-primary)] flex flex-col items-center gap-1 transition-transform active:scale-95"
      style={{ backgroundColor: sticker.bg }}
      title={sticker.label}
    >
      <div className="scale-75 -my-2">
        <StickerSvgArtwork sticker={sticker} />
      </div>
      <span className="text-[10px] font-bold truncate max-w-full" style={{ color: sticker.accent }}>
        {sticker.label}
      </span>
    </button>
  );
}

export function OrbitGifCard({
  gifId,
  customCaption,
  compact = false,
}: {
  gifId?: string;
  customCaption?: string;
  compact?: boolean;
}) {
  const gif = getGifById(gifId);
  if (!gif) {
    return (
      <div className="px-4 py-3 rounded-xl bg-[var(--accent-tint)] text-[var(--accent-soft)] text-xs font-semibold">
        GIF
      </div>
    );
  }

  const animClass =
    gif.animation === 'bounce'
      ? 'animate-bounce'
      : gif.animation === 'pulse'
        ? 'animate-pulse'
        : gif.animation === 'wiggle'
          ? 'animate-pulse'
          : 'animate-bounce';

  const top = customCaption?.trim() ? customCaption.trim().toUpperCase() : gif.topText;

  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-gradient-to-br ${gif.gradient} text-white select-none ${
        compact ? 'p-2.5 min-h-[96px]' : 'p-3.5 w-56 sm:w-64 min-h-[144px]'
      } flex flex-col items-center justify-between text-center shadow-sm`}
    >
      <span className="self-start px-1.5 py-0.5 rounded bg-black/35 text-[9px] font-bold tracking-wider">
        GIF
      </span>
      <p className={`${compact ? 'text-[10px]' : 'text-xs'} font-black tracking-wide drop-shadow-sm line-clamp-1`}>
        {top}
      </p>
      <div className={`${compact ? 'text-2xl my-1' : 'text-4xl my-2'} ${animClass}`} aria-hidden="true">
        {gif.emoji}
      </div>
      <p className={`${compact ? 'text-[10px]' : 'text-xs'} font-black tracking-wide drop-shadow-sm line-clamp-1`}>
        {gif.bottomText}
      </p>
    </div>
  );
}

export function OrbitGifPickerTile({
  gif,
  onSelect,
}: {
  gif: OrbitGifItem;
  onSelect: (gif: OrbitGifItem) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(gif)}
      className="text-left rounded-xl overflow-hidden border border-[var(--border-strong)] hover:border-[var(--accent-primary)] transition-transform active:scale-95"
      title={gif.title}
    >
      <OrbitGifCard gifId={gif.id} compact />
    </button>
  );
}
