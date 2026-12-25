import type {
  ReferralChannel,
  ReferralRewardKey,
  ReferralRewardType,
} from '../types/orbit';
import { getOrbitShareUrl } from './validation';

export interface ReferralMilestoneDefinition {
  key: ReferralRewardKey;
  threshold: number;
  title: string;
  shortLabel: string;
  description: string;
  type: ReferralRewardType;
  gradient: string;
  glowColor: string;
  accentText: string;
  badgeIcon: 'sparkles' | 'frame' | 'palette' | 'crown' | 'gem' | 'trophy';
}

export const EXCLUSIVE_REFERRAL_THEME_ID = 'celestial-crown';
export const REFERRAL_CODE_STORAGE_KEY = 'orbit_referral_code';
export const REFERRAL_ATTRIBUTION_LOCK_KEY = 'orbit_referral_attributed_uid';
export const REFERRAL_VISIT_SESSION_PREFIX = 'orbit_ref_visited_';

export const REFERRAL_MILESTONES: ReferralMilestoneDefinition[] = [
  {
    key: 'starter_badge',
    threshold: 1,
    title: 'Starter Badge',
    shortLabel: 'Starter',
    description: 'Your first verified invite! Displays the shimmering Starter badge on your profile and leaderboard.',
    type: 'badge',
    gradient: 'from-sky-500/25 via-cyan-500/15 to-blue-600/20',
    glowColor: 'rgba(56, 189, 248, 0.35)',
    accentText: 'text-sky-400',
    badgeIcon: 'sparkles',
  },
  {
    key: 'exclusive_frame',
    threshold: 3,
    title: 'Exclusive Profile Frame',
    shortLabel: 'Aura Frame',
    description: 'Unlocks an iridescent animated avatar frame shown everywhere on your profile.',
    type: 'frame',
    gradient: 'from-fuchsia-500/25 via-pink-500/15 to-purple-600/20',
    glowColor: 'rgba(232, 121, 249, 0.38)',
    accentText: 'text-fuchsia-400',
    badgeIcon: 'frame',
  },
  {
    key: 'exclusive_theme',
    threshold: 5,
    title: 'Exclusive Premium Theme',
    shortLabel: 'Crown Theme',
    description: 'Unlocks the limited Celestial Crown theme inside Theme Studio 2.0.',
    type: 'theme',
    gradient: 'from-indigo-500/25 via-violet-500/20 to-amber-500/20',
    glowColor: 'rgba(139, 92, 246, 0.42)',
    accentText: 'text-violet-400',
    badgeIcon: 'palette',
  },
  {
    key: 'golden_creator',
    threshold: 10,
    title: 'Golden Creator Badge',
    shortLabel: 'Gold Creator',
    description: 'Earn the prestigious brushed-gold creator emblem displayed beside your name.',
    type: 'badge',
    gradient: 'from-amber-400/28 via-yellow-500/18 to-orange-500/22',
    glowColor: 'rgba(251, 191, 36, 0.42)',
    accentText: 'text-amber-400',
    badgeIcon: 'crown',
  },
  {
    key: 'vip_decoration',
    threshold: 20,
    title: 'VIP Profile Decoration',
    shortLabel: 'VIP Halo',
    description: 'Adds a radiant VIP banner shimmer and diamond halo decoration to your profile header.',
    type: 'decoration',
    gradient: 'from-emerald-400/25 via-teal-500/18 to-cyan-500/22',
    glowColor: 'rgba(45, 212, 191, 0.42)',
    accentText: 'text-teal-400',
    badgeIcon: 'gem',
  },
  {
    key: 'legendary_ambassador',
    threshold: 50,
    title: 'Legendary Ambassador Badge',
    shortLabel: 'Ambassador',
    description: 'The rarest honor on ORBIT. Grants the mythic Ambassador crown badge & eternal prestige.',
    type: 'badge',
    gradient: 'from-rose-500/30 via-amber-400/22 to-fuchsia-600/28',
    glowColor: 'rgba(244, 63, 142, 0.5)',
    accentText: 'text-rose-400',
    badgeIcon: 'trophy',
  },
];

export const REFERRAL_CODE_REGEX = /^[A-Z0-9]{4,16}$/;

export function normalizeReferralCode(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
}

export function isValidReferralCodeFormat(code: string): boolean {
  return REFERRAL_CODE_REGEX.test(code);
}

export function getCurrentMonthKey(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function formatMonthLabel(monthKey: string): string {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthKey;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return dt.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function generateCandidateReferralCode(seed: string, attempt = 0): string {
  const cleanSeed = seed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const prefix = (cleanSeed.slice(0, 3) || 'ORB').padEnd(3, 'X');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const randomBuf = new Uint32Array(5);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(randomBuf);
  } else {
    for (let i = 0; i < randomBuf.length; i += 1) {
      randomBuf[i] = Math.floor(Math.random() * 1_000_000_000);
    }
  }
  for (let i = 0; i < 5; i += 1) {
    suffix += chars[(randomBuf[i] + attempt * 7 + i * 3) % chars.length];
  }
  return `${prefix}${suffix}`.slice(0, 10);
}

export function getReferralShareUrl(code: string): string {
  const clean = normalizeReferralCode(code);
  return getOrbitShareUrl(`/?ref=${encodeURIComponent(clean)}`);
}

export function buildPersonalizedInviteMessage(
  displayName: string,
  code: string,
  customNote?: string
): string {
  const url = getReferralShareUrl(code);
  const cleanName = displayName.trim() || 'your friend';
  const note = customNote?.trim();
  if (note) {
    return `${note}\n\nJoin me on ORBIT using my invite code ${code}:\n${url}`;
  }
  return `Hey! ${cleanName} invited you to join ORBIT — connect with friends, share moments, customize themes, and play MAFIAnight together.\n\nUse my code ${code} when you sign up:\n${url}`;
}

export function buildShareTargetUrl(
  channel: ReferralChannel,
  message: string,
  referralUrl: string
): string | null {
  switch (channel) {
    case 'whatsapp':
      return `https://wa.me/?text=${encodeURIComponent(message)}`;
    case 'telegram':
      return `https://t.me/share/url?url=${encodeURIComponent(referralUrl)}&text=${encodeURIComponent(message)}`;
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralUrl)}&quote=${encodeURIComponent(message)}`;
    default:
      return null;
  }
}

export function getUnlockedRewardKeysForCount(verifiedCount: number): ReferralRewardKey[] {
  return REFERRAL_MILESTONES.filter((m) => verifiedCount >= m.threshold).map((m) => m.key);
}

export function getNextMilestone(verifiedCount: number): {
  next: ReferralMilestoneDefinition | null;
  previousThreshold: number;
  progressPercent: number;
  remaining: number;
} {
  const next = REFERRAL_MILESTONES.find((m) => verifiedCount < m.threshold) || null;
  if (!next) {
    return {
      next: null,
      previousThreshold: 50,
      progressPercent: 100,
      remaining: 0,
    };
  }
  const nextIdx = REFERRAL_MILESTONES.findIndex((m) => m.key === next.key);
  const previousThreshold = nextIdx > 0 ? REFERRAL_MILESTONES[nextIdx - 1].threshold : 0;
  const span = Math.max(1, next.threshold - previousThreshold);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round(((verifiedCount - previousThreshold) / span) * 100))
  );
  return {
    next,
    previousThreshold,
    progressPercent,
    remaining: Math.max(0, next.threshold - verifiedCount),
  };
}

export function getHighestBadge(
  unlockedRewards: ReferralRewardKey[] | undefined
): ReferralMilestoneDefinition | null {
  if (!unlockedRewards || unlockedRewards.length === 0) return null;
  const set = new Set(unlockedRewards);
  for (let i = REFERRAL_MILESTONES.length - 1; i >= 0; i -= 1) {
    if (set.has(REFERRAL_MILESTONES[i].key)) {
      return REFERRAL_MILESTONES[i];
    }
  }
  return null;
}

export function getStoredReferralCode(): string {
  try {
    const raw = window.localStorage.getItem(REFERRAL_CODE_STORAGE_KEY);
    const clean = normalizeReferralCode(raw);
    return isValidReferralCodeFormat(clean) ? clean : '';
  } catch {
    return '';
  }
}

export function saveReferralCodeIfUnset(rawCode: string): string {
  const clean = normalizeReferralCode(rawCode);
  if (!isValidReferralCodeFormat(clean)) return getStoredReferralCode();
  try {
    const existing = normalizeReferralCode(window.localStorage.getItem(REFERRAL_CODE_STORAGE_KEY));
    // Never overwrite an existing referral attribution
    if (isValidReferralCodeFormat(existing)) {
      return existing;
    }
    window.localStorage.setItem(REFERRAL_CODE_STORAGE_KEY, clean);
    return clean;
  } catch {
    return clean;
  }
}

export function clearPendingReferralCode(): void {
  try {
    window.localStorage.removeItem(REFERRAL_CODE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function extractReferralCodeFromLocation(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const qRef = params.get('ref') || params.get('invite') || params.get('r');
    if (qRef) {
      const clean = normalizeReferralCode(qRef);
      if (isValidReferralCodeFormat(clean)) return clean;
    }
    const pathMatch = window.location.pathname.match(/^\/(?:invite|ref)\/([A-Za-z0-9]{4,16})\/?$/i);
    if (pathMatch?.[1]) {
      const clean = normalizeReferralCode(pathMatch[1]);
      if (isValidReferralCodeFormat(clean)) return clean;
    }
  } catch {
    // ignore malformed URL
  }
  return '';
}
