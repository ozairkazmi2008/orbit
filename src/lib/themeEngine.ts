export type ThemeCategory = 'all' | 'dark' | 'light' | 'nature' | 'premium' | 'special';
export type ThemeGroup = 'default' | 'dark' | 'light' | 'nature' | 'special';

export type BackgroundEffect = 'solid' | 'gradient' | 'texture' | 'image';
export type AccentEffect = 'solid' | 'gradient' | 'neon' | 'glow';
export type CardAppearance = 'rounded' | 'smooth' | 'sharp' | 'glass';
export type ShadowEffect = 'none' | 'soft' | 'medium' | 'glow';
export type AnimationLevel = 'off' | 'subtle' | 'smooth' | 'expressive';
export type InterfaceDensity = 'comfortable' | 'compact';

export interface ThemeColors {
  bgPrimary: string;
  bgSecondary: string;
  bgCard: string;
  bgSidebar: string;
  textPrimary: string;
  textSecondary: string;
  accentPrimary: string;
  accentSecondary: string;
  borderColor: string;
  buttonPrimary: string;
  iconColor: string;
}

export interface ThemeStyleOptions {
  backgroundEffect: BackgroundEffect;
  accentEffect: AccentEffect;
  cardAppearance: CardAppearance;
  shadowEffect: ShadowEffect;
  animationLevel: AnimationLevel;
  gradientAngle: number;
  gradientStart?: string;
  gradientEnd?: string;
  backgroundImageDataUrl?: string;
}

export interface ThemeDefinition {
  id: string;
  name: string;
  description: string;
  group: ThemeGroup;
  categories: Exclude<ThemeCategory, 'all'>[];
  isDark: boolean;
  isBuiltIn?: boolean;
  isCustom?: boolean;
  unlockRequirement?: {
    type: 'referral';
    milestone: number;
    label: string;
    badgeLabel?: string;
  };
  colors: ThemeColors;
  style: ThemeStyleOptions;
  createdAt?: number;
  updatedAt?: number;
}

export interface SmartAppearanceSettings {
  followSystem: boolean;
  autoDarkMode: boolean;
  autoLightMode: boolean;
  preferredDarkThemeId: string;
  preferredLightThemeId: string;
  scheduleEnabled: boolean;
  scheduleStartHour: number;
  scheduleEndHour: number;
  scheduleDayThemeId: string;
  scheduleNightThemeId: string;
  reduceMotion: boolean;
  density: InterfaceDensity;
  highContrast: boolean;
}

export interface ThemeStudioStorageState {
  version: 2;
  activeThemeId: string;
  customThemes: ThemeDefinition[];
  overrides: Partial<ThemeColors>;
  styleOverrides: Partial<ThemeStyleOptions>;
  smart: SmartAppearanceSettings;
}

export const THEME_STORAGE_KEY = 'orbit_theme_studio_v2';
export const THEME_CSS_CACHE_KEY = 'orbit_theme_css_cache_v2';

export const DEFAULT_STYLE_OPTIONS: ThemeStyleOptions = {
  backgroundEffect: 'solid',
  accentEffect: 'gradient',
  cardAppearance: 'rounded',
  shadowEffect: 'soft',
  animationLevel: 'smooth',
  gradientAngle: 135,
};

export const DEFAULT_SMART_SETTINGS: SmartAppearanceSettings = {
  followSystem: false,
  autoDarkMode: false,
  autoLightMode: false,
  preferredDarkThemeId: 'default',
  preferredLightThemeId: 'pure-white',
  scheduleEnabled: false,
  scheduleStartHour: 19,
  scheduleEndHour: 7,
  scheduleDayThemeId: 'pure-white',
  scheduleNightThemeId: 'default',
  reduceMotion: false,
  density: 'comfortable',
  highContrast: false,
};

export const THEME_CATEGORIES: { id: ThemeCategory; label: string }[] = [
  { id: 'all', label: 'All Themes' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'nature', label: 'Nature' },
  { id: 'premium', label: 'Premium' },
  { id: 'special', label: 'Special' },
];

export const BUILT_IN_THEMES: ThemeDefinition[] = [
  // FREE STARTER DARK DEFAULT
  {
    id: 'default',
    name: 'ORBIT Default',
    description: 'The original deep obsidian canvas with vibrant rose-magenta accents.',
    group: 'default',
    categories: ['dark', 'premium'],
    isDark: true,
    isBuiltIn: true,
    colors: {
      bgPrimary: '#09090D',
      bgSecondary: '#15151E',
      bgCard: '#13131A',
      bgSidebar: '#0E0E14',
      textPrimary: '#F8F8FA',
      textSecondary: '#9A98A8',
      accentPrimary: '#F43F8E',
      accentSecondary: '#EC2678',
      borderColor: '#262634',
      buttonPrimary: '#F43F8E',
      iconColor: '#FF7EB6',
    },
    style: {
      backgroundEffect: 'solid',
      accentEffect: 'gradient',
      cardAppearance: 'rounded',
      shadowEffect: 'soft',
      animationLevel: 'smooth',
      gradientAngle: 135,
      gradientStart: '#FF559F',
      gradientEnd: '#EC2678',
    },
  },

  // FREE STARTER LIGHT DEFAULT
  {
    id: 'pure-white',
    name: 'Pure White',
    description: 'Crisp minimalist daylight canvas with soft stone cards and indigo focus.',
    group: 'light',
    categories: ['light', 'premium'],
    isDark: false,
    isBuiltIn: true,
    colors: {
      bgPrimary: '#F5F6FA',
      bgSecondary: '#ECEEF5',
      bgCard: '#FFFFFF',
      bgSidebar: '#FFFFFF',
      textPrimary: '#111827',
      textSecondary: '#5B6476',
      accentPrimary: '#4F46E5',
      accentSecondary: '#6366F1',
      borderColor: '#E2E6F0',
      buttonPrimary: '#4F46E5',
      iconColor: '#4F46E5',
    },
    style: {
      backgroundEffect: 'solid',
      accentEffect: 'solid',
      cardAppearance: 'rounded',
      shadowEffect: 'soft',
      animationLevel: 'smooth',
      gradientAngle: 135,
      gradientStart: '#4F46E5',
      gradientEnd: '#6366F1',
    },
  },

  // UNLOCKABLE VIA INVITE & EARN MILESTONES / BADGES
  {
    id: 'ocean-breeze',
    name: 'Ocean Breeze',
    description: 'Sunlit coastal mist surfaces with refreshing sea-glass turquoise.',
    group: 'nature',
    categories: ['nature', 'light'],
    isDark: false,
    isBuiltIn: true,
    unlockRequirement: {
      type: 'referral',
      milestone: 1,
      label: 'Invite 1 friend',
      badgeLabel: 'Starter Badge',
    },
    colors: {
      bgPrimary: '#ECF7F7',
      bgSecondary: '#DCF0F0',
      bgCard: '#FAFFFF',
      bgSidebar: '#F1FAFA',
      textPrimary: '#0B2B2E',
      textSecondary: '#477276',
      accentPrimary: '#0D9488',
      accentSecondary: '#06B6D4',
      borderColor: '#C4E2E2',
      buttonPrimary: '#0D9488',
      iconColor: '#0D9488',
    },
    style: {
      backgroundEffect: 'gradient',
      accentEffect: 'gradient',
      cardAppearance: 'rounded',
      shadowEffect: 'soft',
      animationLevel: 'smooth',
      gradientAngle: 135,
      gradientStart: '#0D9488',
      gradientEnd: '#06B6D4',
    },
  },
  {
    id: 'arctic-blue',
    name: 'Arctic Blue',
    description: 'Glacial icy neutrals with crisp cerulean interactive controls.',
    group: 'light',
    categories: ['light', 'nature'],
    isDark: false,
    isBuiltIn: true,
    unlockRequirement: {
      type: 'referral',
      milestone: 2,
      label: 'Invite 2 friends',
      badgeLabel: 'Connector',
    },
    colors: {
      bgPrimary: '#EDF4FA',
      bgSecondary: '#E1ECF6',
      bgCard: '#FAFDFF',
      bgSidebar: '#F2F7FC',
      textPrimary: '#0F2236',
      textSecondary: '#4E6B86',
      accentPrimary: '#0284C7',
      accentSecondary: '#0EA5E9',
      borderColor: '#CFE0EE',
      buttonPrimary: '#0284C7',
      iconColor: '#0284C7',
    },
    style: {
      backgroundEffect: 'gradient',
      accentEffect: 'gradient',
      cardAppearance: 'smooth',
      shadowEffect: 'soft',
      animationLevel: 'smooth',
      gradientAngle: 135,
      gradientStart: '#0284C7',
      gradientEnd: '#38BDF8',
    },
  },
  {
    id: 'lavender-dream',
    name: 'Lavender Dream',
    description: 'Airy pastel lilac canvas with refined plum-violet accents.',
    group: 'light',
    categories: ['light'],
    isDark: false,
    isBuiltIn: true,
    unlockRequirement: {
      type: 'referral',
      milestone: 3,
      label: 'Invite 3 friends',
      badgeLabel: 'Aura Frame',
    },
    colors: {
      bgPrimary: '#F4F0FA',
      bgSecondary: '#EAE2F6',
      bgCard: '#FCFAFF',
      bgSidebar: '#F7F3FC',
      textPrimary: '#241838',
      textSecondary: '#6A5A84',
      accentPrimary: '#7C3AED',
      accentSecondary: '#A855F7',
      borderColor: '#DFD3F0',
      buttonPrimary: '#7C3AED',
      iconColor: '#7C3AED',
    },
    style: {
      backgroundEffect: 'gradient',
      accentEffect: 'gradient',
      cardAppearance: 'rounded',
      shadowEffect: 'soft',
      animationLevel: 'smooth',
      gradientAngle: 135,
      gradientStart: '#7C3AED',
      gradientEnd: '#C084FC',
    },
  },
  {
    id: 'rose-quartz',
    name: 'Rose Quartz',
    description: 'Delicate blush porcelain surfaces warmed by rose and coral tones.',
    group: 'light',
    categories: ['light', 'special'],
    isDark: false,
    isBuiltIn: true,
    unlockRequirement: {
      type: 'referral',
      milestone: 4,
      label: 'Invite 4 friends',
      badgeLabel: 'Rising Star',
    },
    colors: {
      bgPrimary: '#FBF1F3',
      bgSecondary: '#F5E4E8',
      bgCard: '#FFFAFB',
      bgSidebar: '#FDF5F7',
      textPrimary: '#301720',
      textSecondary: '#7B5463',
      accentPrimary: '#E11D48',
      accentSecondary: '#F97316',
      borderColor: '#ECD5DC',
      buttonPrimary: '#E11D48',
      iconColor: '#E11D48',
    },
    style: {
      backgroundEffect: 'gradient',
      accentEffect: 'gradient',
      cardAppearance: 'rounded',
      shadowEffect: 'soft',
      animationLevel: 'smooth',
      gradientAngle: 135,
      gradientStart: '#E11D48',
      gradientEnd: '#FB7185',
    },
  },
  {
    id: 'celestial-crown',
    name: 'Celestial Crown',
    description: 'Exclusive Invite & Earn reward theme: deep royal obsidian with iridescent violet and starlight gold.',
    group: 'special',
    categories: ['special', 'premium', 'dark'],
    isDark: true,
    isBuiltIn: true,
    unlockRequirement: {
      type: 'referral',
      milestone: 5,
      label: 'Invite 5 friends',
      badgeLabel: 'Crown Theme',
    },
    colors: {
      bgPrimary: '#080612',
      bgSecondary: '#141028',
      bgCard: '#100C20',
      bgSidebar: '#0B0818',
      textPrimary: '#F7F3FF',
      textSecondary: '#A89EC9',
      accentPrimary: '#A855F7',
      accentSecondary: '#FBBF24',
      borderColor: '#2B214A',
      buttonPrimary: '#9333EA',
      iconColor: '#E9C46A',
    },
    style: {
      backgroundEffect: 'gradient',
      accentEffect: 'glow',
      cardAppearance: 'glass',
      shadowEffect: 'glow',
      animationLevel: 'expressive',
      gradientAngle: 130,
      gradientStart: '#A855F7',
      gradientEnd: '#FBBF24',
    },
  },
  {
    id: 'graphite-pro',
    name: 'Graphite Pro',
    description: 'Understated architectural charcoal with crisp silver typography.',
    group: 'dark',
    categories: ['dark', 'premium'],
    isDark: true,
    isBuiltIn: true,
    unlockRequirement: {
      type: 'referral',
      milestone: 10,
      label: 'Invite 10 friends',
      badgeLabel: 'Golden Creator',
    },
    colors: {
      bgPrimary: '#111214',
      bgSecondary: '#1C1E22',
      bgCard: '#17191C',
      bgSidebar: '#141518',
      textPrimary: '#F4F4F5',
      textSecondary: '#9CA3AF',
      accentPrimary: '#D4D4D8',
      accentSecondary: '#94A3B8',
      borderColor: '#2C2F36',
      buttonPrimary: '#E4E4E7',
      iconColor: '#E4E4E7',
    },
    style: {
      backgroundEffect: 'texture',
      accentEffect: 'solid',
      cardAppearance: 'smooth',
      shadowEffect: 'soft',
      animationLevel: 'subtle',
      gradientAngle: 135,
      gradientStart: '#E4E4E7',
      gradientEnd: '#94A3B8',
    },
  },
  {
    id: 'golden-luxury',
    name: 'Golden Luxury',
    description: 'Obsidian velvet surfaces finished with brushed champagne gold accents.',
    group: 'special',
    categories: ['special', 'premium', 'dark'],
    isDark: true,
    isBuiltIn: true,
    unlockRequirement: {
      type: 'referral',
      milestone: 20,
      label: 'Invite 20 friends',
      badgeLabel: 'VIP Halo',
    },
    colors: {
      bgPrimary: '#0A0907',
      bgSecondary: '#181510',
      bgCard: '#12100C',
      bgSidebar: '#0D0C09',
      textPrimary: '#FBF6EA',
      textSecondary: '#B3A487',
      accentPrimary: '#D4AF37',
      accentSecondary: '#F59E0B',
      borderColor: '#302819',
      buttonPrimary: '#D4AF37',
      iconColor: '#E8C563',
    },
    style: {
      backgroundEffect: 'texture',
      accentEffect: 'glow',
      cardAppearance: 'smooth',
      shadowEffect: 'glow',
      animationLevel: 'smooth',
      gradientAngle: 135,
      gradientStart: '#E8C563',
      gradientEnd: '#B8860B',
    },
  },
];

export function isThemeUnlocked(
  theme: ThemeDefinition,
  verifiedReferrals: number,
  unlockedRewards: string[] = []
): boolean {
  if (!theme.unlockRequirement) return true;
  if (theme.unlockRequirement.type === 'referral') {
    if (verifiedReferrals >= theme.unlockRequirement.milestone) return true;
    // Also honor legacy reward flags synced from Invite & Earn
    if (theme.unlockRequirement.milestone === 5 && unlockedRewards.includes('exclusive_theme')) {
      return true;
    }
    if (theme.unlockRequirement.milestone === 10 && unlockedRewards.includes('golden_creator')) {
      return true;
    }
    if (theme.unlockRequirement.milestone === 20 && unlockedRewards.includes('vip_decoration')) {
      return true;
    }
    return false;
  }
  return true;
}

// ---------- Color & Contrast Utilities ----------

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHex(value: unknown): value is string {
  return typeof value === 'string' && HEX_RE.test(value.trim());
}

export function normalizeHex(value: string, fallback = '#000000'): string {
  const cleaned = value.trim();
  if (HEX_RE.test(cleaned)) return cleaned.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return `#${cleaned.toUpperCase()}`;
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const n = normalizeHex(hex).slice(1);
  return {
    r: parseInt(n.slice(0, 2), 16),
    g: parseInt(n.slice(2, 4), 16),
    b: parseInt(n.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(Number.isFinite(v) ? v : 0)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export function mixHex(hexA: string, hexB: string, ratio: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, ratio));
  return rgbToHex(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const la = getRelativeLuminance(hexA);
  const lb = getRelativeLuminance(hexB);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

export function isDarkColor(hex: string): boolean {
  return getRelativeLuminance(hex) < 0.36;
}

export function getReadableTextOn(bgHex: string): string {
  return getContrastRatio(bgHex, '#FFFFFF') >= getContrastRatio(bgHex, '#0B0C10')
    ? '#FFFFFF'
    : '#0B0C10';
}

// ---------- CSS Variable Computation ----------

export function computeThemeCssVars(
  theme: ThemeDefinition,
  colorOverrides: Partial<ThemeColors> = {},
  styleOverrides: Partial<ThemeStyleOptions> = {},
  smart: SmartAppearanceSettings = DEFAULT_SMART_SETTINGS
): Record<string, string> {
  const colors: ThemeColors = { ...theme.colors, ...colorOverrides };
  const style: ThemeStyleOptions = { ...DEFAULT_STYLE_OPTIONS, ...theme.style, ...styleOverrides };
  const dark = isDarkColor(colors.bgPrimary);

  const primaryBtnText = getReadableTextOn(colors.buttonPrimary);
  const gradStart = style.gradientStart && isValidHex(style.gradientStart) ? style.gradientStart : colors.accentPrimary;
  const gradEnd = style.gradientEnd && isValidHex(style.gradientEnd) ? style.gradientEnd : colors.accentSecondary;

  const isExactDefault =
    theme.id === 'default' &&
    Object.keys(colorOverrides).length === 0 &&
    !smart.highContrast &&
    style.cardAppearance === 'rounded' &&
    style.backgroundEffect === 'solid' &&
    style.accentEffect === 'gradient';

  // High contrast mode adjustments
  const textPrimary = smart.highContrast ? (dark ? '#FFFFFF' : '#000000') : colors.textPrimary;
  const textSecondary = smart.highContrast
    ? dark
      ? '#E4E4EA'
      : '#1F2937'
    : colors.textSecondary;
  const textBody = smart.highContrast
    ? textPrimary
    : mixHex(textPrimary, textSecondary, 0.38);
  const textMuted = smart.highContrast
    ? textSecondary
    : mixHex(textSecondary, colors.bgPrimary, 0.25);

  const borderColor = isExactDefault
    ? 'rgba(255, 255, 255, 0.085)'
    : smart.highContrast
    ? dark
      ? rgba('#FFFFFF', 0.42)
      : rgba('#000000', 0.42)
    : colors.borderColor;
  const borderSubtle = isExactDefault
    ? 'rgba(255, 255, 255, 0.06)'
    : smart.highContrast
    ? borderColor
    : rgba(colors.borderColor, dark ? 0.65 : 0.72);
  const borderStrong = smart.highContrast
    ? borderColor
    : dark
    ? mixHex(colors.borderColor, '#FFFFFF', 0.14)
    : mixHex(colors.borderColor, '#000000', 0.14);

  const cardBg =
    style.cardAppearance === 'glass'
      ? rgba(colors.bgCard, dark ? 0.68 : 0.76)
      : colors.bgCard;
  const cardElevated = dark
    ? mixHex(colors.bgSecondary, '#FFFFFF', 0.05)
    : mixHex(colors.bgCard, colors.bgSecondary, 0.48);
  const hoverBg = dark
    ? mixHex(colors.bgCard, '#FFFFFF', 0.065)
    : mixHex(colors.bgCard, '#000000', 0.045);
  const activeSurface = dark
    ? mixHex(colors.bgCard, '#FFFFFF', 0.095)
    : mixHex(colors.bgCard, '#000000', 0.075);
  const subtleOverlay = dark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(15, 23, 42, 0.04)';
  const subtleOverlayStrong = dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(15, 23, 42, 0.07)';

  const accentHover = mixHex(colors.accentPrimary, dark ? '#FFFFFF' : '#000000', 0.12);
  const accentSoft = colors.iconColor || mixHex(colors.accentPrimary, dark ? '#FFFFFF' : '#000000', 0.22);
  const accentTint = rgba(colors.accentPrimary, dark ? 0.16 : 0.12);
  const accentTintStrong = rgba(colors.accentPrimary, dark ? 0.24 : 0.18);
  const accentBorder = rgba(colors.accentPrimary, dark ? 0.36 : 0.32);

  // Card radius
  const cardRadius =
    style.cardAppearance === 'sharp'
      ? '4px'
      : style.cardAppearance === 'smooth'
      ? '12px'
      : '18px';
  const controlRadius =
    style.cardAppearance === 'sharp'
      ? '4px'
      : style.cardAppearance === 'smooth'
      ? '10px'
      : '12px';

  // Shadows
  const shadowColor =
    style.shadowEffect === 'glow'
      ? rgba(colors.accentPrimary, 0.34)
      : dark
      ? 'rgba(0, 0, 0, 0.65)'
      : 'rgba(15, 23, 42, 0.12)';
  const cardShadow =
    style.shadowEffect === 'none'
      ? 'none'
      : style.shadowEffect === 'soft'
      ? dark
        ? '0 10px 28px -16px rgba(0, 0, 0, 0.6)'
        : '0 8px 24px -14px rgba(15, 23, 42, 0.12)'
      : style.shadowEffect === 'medium'
      ? dark
        ? '0 18px 42px -16px rgba(0, 0, 0, 0.78)'
        : '0 14px 36px -14px rgba(15, 23, 42, 0.18)'
      : `0 14px 38px -14px ${rgba(colors.accentPrimary, 0.32)}, 0 0 0 1px ${rgba(colors.accentPrimary, 0.22)}`;

  // Accent/button gradient
  const buttonGradient =
    style.accentEffect === 'solid'
      ? colors.buttonPrimary
      : `linear-gradient(${style.gradientAngle}deg, ${gradStart} 0%, ${gradEnd} 100%)`;
  const buttonShadow =
    style.accentEffect === 'neon'
      ? `0 0 18px ${rgba(colors.accentPrimary, 0.62)}, 0 0 36px ${rgba(colors.accentSecondary, 0.32)}`
      : style.accentEffect === 'glow'
      ? `0 10px 28px -4px ${rgba(colors.accentPrimary, 0.56)}`
      : style.accentEffect === 'solid'
      ? 'none'
      : `0 8px 24px -6px ${rgba(colors.accentPrimary, 0.5)}`;
  const accentGlow =
    style.accentEffect === 'neon'
      ? `0 0 14px ${rgba(colors.accentPrimary, 0.55)}`
      : style.accentEffect === 'glow'
      ? `0 0 22px ${rgba(colors.accentPrimary, 0.28)}`
      : 'none';

  // Background effect
  let bgImageLayer = 'none';
  if (style.backgroundEffect === 'gradient') {
    bgImageLayer = `radial-gradient(ellipse 80% 55% at 12% 0%, ${rgba(colors.accentPrimary, dark ? 0.16 : 0.11)} 0%, transparent 62%), radial-gradient(ellipse 65% 50% at 92% 100%, ${rgba(colors.accentSecondary, dark ? 0.14 : 0.09)} 0%, transparent 60%)`;
  } else if (style.backgroundEffect === 'texture') {
    const dotColor = encodeURIComponent(dark ? rgba('#FFFFFF', 0.055) : rgba('#0F172A', 0.055));
    bgImageLayer = `radial-gradient(ellipse 70% 45% at 50% 0%, ${rgba(colors.accentPrimary, dark ? 0.08 : 0.05)} 0%, transparent 60%), url("data:image/svg+xml,%3Csvg width='24' height='24' viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle cx='1' cy='1' r='1' fill='${dotColor}'/%3E%3C/svg%3E")`;
  } else if (
    style.backgroundEffect === 'image' &&
    style.backgroundImageDataUrl &&
    isSafeImageDataUrl(style.backgroundImageDataUrl)
  ) {
    const scrim = rgba(colors.bgPrimary, dark ? 0.72 : 0.78);
    bgImageLayer = `linear-gradient(${scrim}, ${scrim}), url("${style.backgroundImageDataUrl}")`;
  } else if (style.backgroundEffect === 'image') {
    // Graceful atmospheric mesh if image mode selected before upload
    bgImageLayer = `radial-gradient(circle at 18% 18%, ${rgba(colors.accentPrimary, dark ? 0.22 : 0.14)} 0%, transparent 48%), radial-gradient(circle at 82% 24%, ${rgba(colors.accentSecondary, dark ? 0.2 : 0.12)} 0%, transparent 50%), radial-gradient(circle at 50% 88%, ${rgba(colors.accentPrimary, dark ? 0.14 : 0.09)} 0%, transparent 55%)`;
  }

  const effAnim: AnimationLevel = smart.reduceMotion ? 'off' : style.animationLevel;
  const motionDuration =
    effAnim === 'off'
      ? '0ms'
      : effAnim === 'subtle'
      ? '140ms'
      : effAnim === 'expressive'
      ? '340ms'
      : '210ms';

  return {
    // Core semantic tokens requested
    '--bg-primary': colors.bgPrimary,
    '--bg-secondary': colors.bgSecondary,
    '--bg-card': cardBg,
    '--bg-card-solid': colors.bgCard,
    '--bg-card-elevated': cardElevated,
    '--bg-sidebar': colors.bgSidebar,
    '--text-primary': textPrimary,
    '--text-secondary': textSecondary,
    '--text-body': textBody,
    '--text-muted': textMuted,
    '--accent-primary': colors.accentPrimary,
    '--accent-secondary': colors.accentSecondary,
    '--accent-hover': accentHover,
    '--accent-soft': accentSoft,
    '--accent-contrast': getReadableTextOn(colors.accentPrimary),
    '--accent-tint': accentTint,
    '--accent-tint-strong': accentTintStrong,
    '--accent-border': accentBorder,
    '--border-color': borderColor,
    '--border-subtle': borderSubtle,
    '--border-strong': borderStrong,
    '--button-primary': colors.buttonPrimary,
    '--button-primary-text': primaryBtnText,
    '--button-secondary': colors.bgSecondary,
    '--button-secondary-text': textPrimary,
    '--input-background': dark ? mixHex(colors.bgSecondary, colors.bgCard, 0.35) : colors.bgCard,
    '--hover-background': hoverBg,
    '--active-surface': activeSurface,
    '--subtle-overlay': subtleOverlay,
    '--subtle-overlay-strong': subtleOverlayStrong,
    '--shadow-color': shadowColor,
    '--card-shadow': cardShadow,
    '--card-radius': cardRadius,
    '--control-radius': controlRadius,
    '--card-backdrop': style.cardAppearance === 'glass' ? 'blur(18px)' : 'none',
    '--gradient-primary': buttonGradient,
    '--button-shadow': buttonShadow,
    '--accent-glow': accentGlow,
    '--modal-background': colors.bgCard,
    '--icon-color': colors.iconColor,
    '--bg-effect-layer': bgImageLayer,
    '--motion-duration': motionDuration,
    '--density-pad': smart.density === 'compact' ? '0.75rem' : '1.25rem',
    '--density-gap': smart.density === 'compact' ? '0.625rem' : '1.25rem',
    '--status-success': dark ? '#34D399' : '#059669',
    '--status-warning': dark ? '#FBBF24' : '#D97706',
    '--status-error': dark ? '#F87171' : '#DC2626',
    '--status-info': dark ? '#38BDF8' : '#0284C7',

    // Legacy --orbit-* aliases mapped cleanly to semantic vars
    '--orbit-bg': colors.bgPrimary,
    '--orbit-surface': colors.bgCard,
    '--orbit-surface-elevated': cardElevated,
    '--orbit-bg-secondary': colors.bgSecondary,
    '--orbit-text': textPrimary,
    '--orbit-text-secondary': textSecondary,
    '--orbit-brand': colors.accentPrimary,
    '--orbit-brand-hover': accentHover,
    '--orbit-brand-soft': accentSoft,
    '--orbit-accent-light': accentTint,
    '--orbit-peach': accentSoft,
    '--orbit-border': borderColor,
  };
}

// ---------- Safe Validation & Import / Export ----------

export function isSafeImageDataUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  if (url.length > 2_800_000) return false;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url);
}

const VALID_BG_EFFECTS: BackgroundEffect[] = ['solid', 'gradient', 'texture', 'image'];
const VALID_ACCENT_EFFECTS: AccentEffect[] = ['solid', 'gradient', 'neon', 'glow'];
const VALID_CARD_APPEARANCES: CardAppearance[] = ['rounded', 'smooth', 'sharp', 'glass'];
const VALID_SHADOW_EFFECTS: ShadowEffect[] = ['none', 'soft', 'medium', 'glow'];
const VALID_ANIM_LEVELS: AnimationLevel[] = ['off', 'subtle', 'smooth', 'expressive'];
const VALID_GROUPS: ThemeGroup[] = ['default', 'dark', 'light', 'nature', 'special'];

function sanitizeStyle(raw: unknown): ThemeStyleOptions {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const angle = typeof s.gradientAngle === 'number' && Number.isFinite(s.gradientAngle)
    ? Math.max(0, Math.min(360, Math.round(s.gradientAngle)))
    : 135;
  return {
    backgroundEffect: VALID_BG_EFFECTS.includes(s.backgroundEffect as BackgroundEffect)
      ? (s.backgroundEffect as BackgroundEffect)
      : 'solid',
    accentEffect: VALID_ACCENT_EFFECTS.includes(s.accentEffect as AccentEffect)
      ? (s.accentEffect as AccentEffect)
      : 'gradient',
    cardAppearance: VALID_CARD_APPEARANCES.includes(s.cardAppearance as CardAppearance)
      ? (s.cardAppearance as CardAppearance)
      : 'rounded',
    shadowEffect: VALID_SHADOW_EFFECTS.includes(s.shadowEffect as ShadowEffect)
      ? (s.shadowEffect as ShadowEffect)
      : 'soft',
    animationLevel: VALID_ANIM_LEVELS.includes(s.animationLevel as AnimationLevel)
      ? (s.animationLevel as AnimationLevel)
      : 'smooth',
    gradientAngle: angle,
    ...(isValidHex(s.gradientStart) ? { gradientStart: normalizeHex(s.gradientStart) } : {}),
    ...(isValidHex(s.gradientEnd) ? { gradientEnd: normalizeHex(s.gradientEnd) } : {}),
    ...(isSafeImageDataUrl(s.backgroundImageDataUrl)
      ? { backgroundImageDataUrl: s.backgroundImageDataUrl }
      : {}),
  };
}

export function sanitizeImportedTheme(rawJson: unknown): { ok: true; theme: ThemeDefinition } | { ok: false; error: string } {
  if (!rawJson || typeof rawJson !== 'object') {
    return { ok: false, error: 'Invalid JSON structure. Expected a theme object.' };
  }
  const obj = rawJson as Record<string, unknown>;
  const candidate = (obj.format === 'orbit-theme' && obj.theme && typeof obj.theme === 'object'
    ? obj.theme
    : obj) as Record<string, unknown>;

  const name = typeof candidate.name === 'string' ? candidate.name.trim().slice(0, 48) : '';
  if (!name) {
    return { ok: false, error: 'Theme JSON is missing a valid theme name.' };
  }
  const rawColors = candidate.colors as Record<string, unknown> | undefined;
  if (!rawColors || typeof rawColors !== 'object') {
    return { ok: false, error: 'Theme JSON is missing its colors object.' };
  }

  const requiredColorKeys: (keyof ThemeColors)[] = [
    'bgPrimary',
    'bgSecondary',
    'bgCard',
    'bgSidebar',
    'textPrimary',
    'textSecondary',
    'accentPrimary',
    'accentSecondary',
    'borderColor',
    'buttonPrimary',
    'iconColor',
  ];

  const fallbackColors = BUILT_IN_THEMES[0].colors;
  const sanitizedColors = { ...fallbackColors };
  let validCount = 0;
  for (const key of requiredColorKeys) {
    if (isValidHex(rawColors[key])) {
      sanitizedColors[key] = normalizeHex(rawColors[key] as string);
      validCount++;
    }
  }
  if (validCount < 4) {
    return {
      ok: false,
      error: 'Theme colors must use valid 6-digit hex codes (for example #09090D).',
    };
  }

  const description =
    typeof candidate.description === 'string'
      ? candidate.description.trim().slice(0, 140)
      : 'Imported custom theme configuration.';
  const isDark = isDarkColor(sanitizedColors.bgPrimary);
  const group: ThemeGroup = VALID_GROUPS.includes(candidate.group as ThemeGroup)
    ? (candidate.group as ThemeGroup)
    : isDark
    ? 'dark'
    : 'light';

  const now = Date.now();
  return {
    ok: true,
    theme: {
      id: `custom-${now}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      description,
      group,
      categories: [isDark ? 'dark' : 'light', 'special'],
      isDark,
      isCustom: true,
      colors: sanitizedColors,
      style: sanitizeStyle(candidate.style),
      createdAt: now,
      updatedAt: now,
    },
  };
}

export function buildExportPayload(theme: ThemeDefinition, overrides: Partial<ThemeColors> = {}, styleOverrides: Partial<ThemeStyleOptions> = {}) {
  return {
    format: 'orbit-theme',
    version: 2,
    exportedAt: new Date().toISOString(),
    theme: {
      name: theme.name,
      description: theme.description,
      group: theme.group,
      isDark: isDarkColor({ ...theme.colors, ...overrides }.bgPrimary),
      colors: { ...theme.colors, ...overrides },
      style: { ...DEFAULT_STYLE_OPTIONS, ...theme.style, ...styleOverrides },
    },
  };
}

// ---------- Storage & Smart Resolution ----------

export function createDefaultStorageState(): ThemeStudioStorageState {
  return {
    version: 2,
    activeThemeId: 'default',
    customThemes: [],
    overrides: {},
    styleOverrides: {},
    smart: { ...DEFAULT_SMART_SETTINGS },
  };
}

export function loadThemeStudioState(): ThemeStudioStorageState {
  if (typeof window === 'undefined') return createDefaultStorageState();
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return createDefaultStorageState();
    const parsed = JSON.parse(raw) as Partial<ThemeStudioStorageState>;
    const customThemes = Array.isArray(parsed.customThemes)
      ? parsed.customThemes
          .map((t) => sanitizeImportedTheme(t))
          .filter((r): r is { ok: true; theme: ThemeDefinition } => r.ok)
          .map((r, idx) => ({
            ...r.theme,
            id:
              typeof parsed.customThemes?.[idx]?.id === 'string' &&
              parsed.customThemes[idx].id.startsWith('custom-')
                ? parsed.customThemes[idx].id
                : r.theme.id,
          }))
      : [];

    const validOverrides: Partial<ThemeColors> = {};
    if (parsed.overrides && typeof parsed.overrides === 'object') {
      for (const [k, v] of Object.entries(parsed.overrides)) {
        if (isValidHex(v)) {
          validOverrides[k as keyof ThemeColors] = normalizeHex(v);
        }
      }
    }

    const styleOverrides: Partial<ThemeStyleOptions> = {};
    if (parsed.styleOverrides && typeof parsed.styleOverrides === 'object') {
      const s = parsed.styleOverrides;
      if (s.backgroundEffect && VALID_BG_EFFECTS.includes(s.backgroundEffect)) styleOverrides.backgroundEffect = s.backgroundEffect;
      if (s.accentEffect && VALID_ACCENT_EFFECTS.includes(s.accentEffect)) styleOverrides.accentEffect = s.accentEffect;
      if (s.cardAppearance && VALID_CARD_APPEARANCES.includes(s.cardAppearance)) styleOverrides.cardAppearance = s.cardAppearance;
      if (s.shadowEffect && VALID_SHADOW_EFFECTS.includes(s.shadowEffect)) styleOverrides.shadowEffect = s.shadowEffect;
      if (s.animationLevel && VALID_ANIM_LEVELS.includes(s.animationLevel)) styleOverrides.animationLevel = s.animationLevel;
      if (typeof s.gradientAngle === 'number' && Number.isFinite(s.gradientAngle)) styleOverrides.gradientAngle = Math.max(0, Math.min(360, Math.round(s.gradientAngle)));
      if (isValidHex(s.gradientStart)) styleOverrides.gradientStart = normalizeHex(s.gradientStart);
      if (isValidHex(s.gradientEnd)) styleOverrides.gradientEnd = normalizeHex(s.gradientEnd);
      if (isSafeImageDataUrl(s.backgroundImageDataUrl)) styleOverrides.backgroundImageDataUrl = s.backgroundImageDataUrl;
    }

    const validIds = new Set([
      ...BUILT_IN_THEMES.map((t) => t.id),
      ...customThemes.map((t) => t.id),
    ]);
    const ensureValidThemeId = (id: unknown, fallback: string) =>
      typeof id === 'string' && validIds.has(id) ? id : fallback;

    const smart: SmartAppearanceSettings = {
      ...DEFAULT_SMART_SETTINGS,
      ...(parsed.smart && typeof parsed.smart === 'object' ? parsed.smart : {}),
    };
    smart.preferredDarkThemeId = ensureValidThemeId(smart.preferredDarkThemeId, 'default');
    smart.preferredLightThemeId = ensureValidThemeId(smart.preferredLightThemeId, 'pure-white');
    smart.scheduleDayThemeId = ensureValidThemeId(smart.scheduleDayThemeId, 'pure-white');
    smart.scheduleNightThemeId = ensureValidThemeId(smart.scheduleNightThemeId, 'default');

    return {
      version: 2,
      activeThemeId: ensureValidThemeId(parsed.activeThemeId, 'default'),
      customThemes,
      overrides: validOverrides,
      styleOverrides,
      smart,
    };
  } catch {
    return createDefaultStorageState();
  }
}

export function saveThemeStudioState(state: ThemeStudioStorageState, cssVars: Record<string, string>, isDark: boolean) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(state));
    window.localStorage.setItem(
      THEME_CSS_CACHE_KEY,
      JSON.stringify({
        isDark,
        bgPrimary: cssVars['--bg-primary'],
        textPrimary: cssVars['--text-primary'],
        accentPrimary: cssVars['--accent-primary'],
        vars: cssVars,
      })
    );
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function resolveScheduledThemeId(smart: SmartAppearanceSettings, systemPrefersDark: boolean, now = new Date()): string | null {
  if (smart.scheduleEnabled) {
    const h = now.getHours();
    const start = smart.scheduleStartHour;
    const end = smart.scheduleEndHour;
    const isNight = start > end ? h >= start || h < end : h >= start && h < end;
    return isNight ? smart.scheduleNightThemeId : smart.scheduleDayThemeId;
  }
  if (smart.followSystem) {
    return systemPrefersDark ? smart.preferredDarkThemeId : smart.preferredLightThemeId;
  }
  if (smart.autoDarkMode && systemPrefersDark) {
    return smart.preferredDarkThemeId;
  }
  if (smart.autoLightMode && !systemPrefersDark) {
    return smart.preferredLightThemeId;
  }
  return null;
}
