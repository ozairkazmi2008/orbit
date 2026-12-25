import React from 'react';
import {
  Bell,
  Compass,
  Heart,
  Home,
  MessageCircle,
  Share2,
  User,
} from 'lucide-react';
import {
  DEFAULT_STYLE_OPTIONS,
  isDarkColor,
  rgba,
  type ThemeColors,
  type ThemeDefinition,
  type ThemeStyleOptions,
} from '../../lib/themeEngine';

interface ThemeMiniPreviewProps {
  theme: ThemeDefinition;
  colorsOverride?: Partial<ThemeColors>;
  styleOverride?: Partial<ThemeStyleOptions>;
  compact?: boolean;
}

/**
 * Miniature architectural replica of the actual ORBIT social media app
 * rendered inside every Theme Studio preview card.
 */
export const ThemeMiniPreview: React.FC<ThemeMiniPreviewProps> = ({
  theme,
  colorsOverride,
  styleOverride,
  compact = false,
}) => {
  const c: ThemeColors = { ...theme.colors, ...colorsOverride };
  const s: ThemeStyleOptions = { ...DEFAULT_STYLE_OPTIONS, ...theme.style, ...styleOverride };
  const dark = isDarkColor(c.bgPrimary);

  const gradStart = s.gradientStart || c.accentPrimary;
  const gradEnd = s.gradientEnd || c.accentSecondary;
  const accentFill =
    s.accentEffect === 'solid'
      ? c.buttonPrimary
      : `linear-gradient(${s.gradientAngle}deg, ${gradStart} 0%, ${gradEnd} 100%)`;

  const cardRad =
    s.cardAppearance === 'sharp' ? 3 : s.cardAppearance === 'smooth' ? 7 : 10;
  const cardBg =
    s.cardAppearance === 'glass' ? rgba(c.bgCard, dark ? 0.72 : 0.78) : c.bgCard;
  const mutedBar = rgba(c.textSecondary, 0.34);
  const strongBar = rgba(c.textPrimary, 0.78);
  const subtleSurface = rgba(c.textPrimary, dark ? 0.06 : 0.05);

  let bgLayer = c.bgPrimary;
  if (s.backgroundEffect === 'gradient') {
    bgLayer = `radial-gradient(circle at 12% 0%, ${rgba(c.accentPrimary, dark ? 0.28 : 0.18)} 0%, transparent 55%), radial-gradient(circle at 95% 100%, ${rgba(c.accentSecondary, dark ? 0.24 : 0.15)} 0%, transparent 55%), ${c.bgPrimary}`;
  } else if (s.backgroundEffect === 'texture') {
    bgLayer = `radial-gradient(circle at 50% 0%, ${rgba(c.accentPrimary, 0.14)} 0%, transparent 60%), radial-gradient(${rgba(c.textPrimary, 0.09)} 0.75px, transparent 0.75px) 0 0 / 8px 8px, ${c.bgPrimary}`;
  } else if (s.backgroundEffect === 'image' && s.backgroundImageDataUrl) {
    const scrim = rgba(c.bgPrimary, dark ? 0.68 : 0.75);
    bgLayer = `linear-gradient(${scrim}, ${scrim}), url("${s.backgroundImageDataUrl}") center/cover`;
  }

  return (
    <div
      className={`relative w-full overflow-hidden select-none ${compact ? 'h-32' : 'h-40'}`}
      style={{
        background: bgLayer,
        borderBottom: `1px solid ${c.borderColor}`,
      }}
    >
      <div className="flex h-full w-full p-2.5 gap-2">
        {/* Mini navigation sidebar */}
        <div
          className="w-10 shrink-0 flex flex-col items-center justify-between py-2 px-1"
          style={{
            backgroundColor: c.bgSidebar,
            border: `1px solid ${c.borderColor}`,
            borderRadius: Math.max(4, cardRad - 1),
          }}
        >
          <div className="flex flex-col items-center gap-2">
            {/* Brand mark */}
            <div
              className="w-4 h-4 rounded-full"
              style={{
                background: accentFill,
                boxShadow:
                  s.accentEffect === 'neon' || s.accentEffect === 'glow'
                    ? `0 0 10px ${rgba(c.accentPrimary, 0.65)}`
                    : undefined,
              }}
            />
            <div
              className="w-6 h-5 rounded-md flex items-center justify-center"
              style={{ backgroundColor: rgba(c.accentPrimary, 0.18), color: c.iconColor }}
            >
              <Home className="w-2.5 h-2.5" />
            </div>
            <Compass className="w-2.5 h-2.5" style={{ color: c.textSecondary }} />
            <Bell className="w-2.5 h-2.5" style={{ color: c.textSecondary }} />
            <User className="w-2.5 h-2.5" style={{ color: c.textSecondary }} />
          </div>
          {/* Mini profile avatar at bottom */}
          <div
            className="w-4 h-4 rounded-full"
            style={{
              background: `linear-gradient(135deg, ${c.accentPrimary}, ${c.accentSecondary})`,
              border: `1.5px solid ${c.bgCard}`,
            }}
          />
        </div>

        {/* Mini feed column */}
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          {/* Mini post card */}
          <div
            className="p-2 flex flex-col gap-1.5 flex-1 min-h-0"
            style={{
              backgroundColor: cardBg,
              border: `1px solid ${c.borderColor}`,
              borderRadius: cardRad,
              backdropFilter: s.cardAppearance === 'glass' ? 'blur(10px)' : undefined,
              boxShadow:
                s.shadowEffect === 'glow'
                  ? `0 0 14px -4px ${rgba(c.accentPrimary, 0.4)}`
                  : s.shadowEffect === 'medium'
                  ? `0 6px 14px -6px ${rgba('#000000', dark ? 0.55 : 0.16)}`
                  : undefined,
            }}
          >
            {/* Post header */}
            <div className="flex items-center gap-1.5">
              <div
                className="w-4.5 h-4.5 rounded-full shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${c.accentSecondary}, ${c.accentPrimary})`,
                }}
              />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="h-1.5 w-14 rounded-full" style={{ backgroundColor: strongBar }} />
                <div className="h-1 w-9 rounded-full" style={{ backgroundColor: mutedBar }} />
              </div>
              <div
                className="h-3 px-1.5 rounded-full flex items-center text-[6px] font-semibold"
                style={{
                  background: accentFill,
                  color: isDarkColor(c.buttonPrimary) ? '#FFFFFF' : '#0B0C10',
                }}
              >
                Follow
              </div>
            </div>

            {/* Post media preview bar */}
            <div
              className="flex-1 min-h-[26px] w-full overflow-hidden relative"
              style={{
                borderRadius: Math.max(2, cardRad - 4),
                background: `linear-gradient(125deg, ${rgba(c.accentPrimary, dark ? 0.34 : 0.22)} 0%, ${rgba(c.accentSecondary, dark ? 0.26 : 0.16)} 55%, ${c.bgSecondary} 100%)`,
                border: `1px solid ${rgba(c.borderColor, 0.7)}`,
              }}
            >
              <div
                className="absolute -bottom-3 -right-2 w-12 h-12 rounded-full blur-md opacity-70"
                style={{ backgroundColor: c.accentPrimary }}
              />
              <div
                className="absolute top-2 left-2 w-8 h-1 rounded-full"
                style={{ backgroundColor: rgba(c.textPrimary, 0.65) }}
              />
              <div
                className="absolute top-4 left-2 w-12 h-1 rounded-full"
                style={{ backgroundColor: rgba(c.textPrimary, 0.32) }}
              />
            </div>

            {/* Mini post action row */}
            <div className="flex items-center justify-between pt-0.5">
              <div className="flex items-center gap-2">
                <Heart className="w-2.5 h-2.5" style={{ color: c.accentPrimary, fill: c.accentPrimary }} />
                <MessageCircle className="w-2.5 h-2.5" style={{ color: c.textSecondary }} />
                <Share2 className="w-2.5 h-2.5" style={{ color: c.textSecondary }} />
              </div>
              <div className="h-1.5 w-6 rounded-full" style={{ backgroundColor: mutedBar }} />
            </div>
          </div>

          {/* Mini secondary content strip */}
          {!compact && (
            <div
              className="h-7 px-2 flex items-center justify-between gap-2 shrink-0"
              style={{
                backgroundColor: c.bgSecondary,
                border: `1px solid ${c.borderColor}`,
                borderRadius: Math.max(3, cardRad - 2),
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: subtleSurface, border: `1px solid ${c.borderColor}` }} />
                <div className="h-1.5 w-16 rounded-full" style={{ backgroundColor: mutedBar }} />
              </div>
              <div className="h-2.5 w-7 rounded-full shrink-0" style={{ background: accentFill }} />
            </div>
          )}
        </div>

        {/* Mini right rail card on non-compact */}
        {!compact && (
          <div className="hidden sm:flex w-14 shrink-0 flex-col gap-1.5">
            <div
              className="flex-1 p-1.5 flex flex-col gap-1.5"
              style={{
                backgroundColor: cardBg,
                border: `1px solid ${c.borderColor}`,
                borderRadius: Math.max(3, cardRad - 2),
              }}
            >
              <div className="h-1.5 w-8 rounded-full" style={{ backgroundColor: strongBar }} />
              <div className="h-4 w-full rounded" style={{ backgroundColor: subtleSurface }} />
              <div className="h-4 w-full rounded" style={{ backgroundColor: subtleSurface }} />
              <div className="mt-auto h-2.5 w-full rounded-full" style={{ backgroundColor: rgba(c.accentPrimary, 0.2), border: `1px solid ${rgba(c.accentPrimary, 0.35)}` }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
