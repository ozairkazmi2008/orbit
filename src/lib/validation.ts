// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules

export const ORBIT_DOMAIN = 'orbiting.devs.surf';
export const ORBIT_BASE_URL = 'https://orbiting.devs.surf';
export const ORBIT_ALLOWED_DOMAINS = ['orbiting.devs.surf', 'orbit.dev', 'www.orbit.dev'] as const;

export function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  return configured;
}

/** WebSocket base (ws:// or wss://, no path). Uses VITE_WS_URL, else derives from the API URL, else same origin. */
export function getWsBaseUrl(): string {
  const explicit = (import.meta.env.VITE_WS_URL || '').trim().replace(/\/+$/, '');
  const source = explicit || getApiBaseUrl();
  if (source) {
    try {
      const parsed = new URL(source);
      const proto = parsed.protocol === 'https:' || parsed.protocol === 'wss:' ? 'wss:' : 'ws:';
      return `${proto}//${parsed.host}`;
    } catch {
      // fall through to same origin
    }
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}`;
}

export function resolveApiUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith('blob:') || pathOrUrl.startsWith('data:')) {
    return pathOrUrl;
  }
  const base = getApiBaseUrl();
  if (!base) return pathOrUrl;
  return pathOrUrl.startsWith('/') ? `${base}${pathOrUrl}` : `${base}/${pathOrUrl}`;
}

export function resolveMediaUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('/api/media/') || url.startsWith('/api/chat-media/')) {
    return resolveApiUrl(url);
  }
  return url;
}

export function getOrbitShareUrl(queryPath = ''): string {
  if (
    typeof window !== 'undefined' &&
    (ORBIT_ALLOWED_DOMAINS as readonly string[]).includes(window.location.hostname)
  ) {
    return `${window.location.origin}${queryPath}`;
  }
  return `${ORBIT_BASE_URL}${queryPath}`;
}

export const VALIDATION_LIMITS = {
  ID_MAX: 128,
  USERNAME_MIN: 3,
  USERNAME_MAX: 30,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 60,
  BIO_MAX: 300,
  LOCATION_MAX: 80,
  WEBSITE_MAX: 200,
  MEDIA_URL_MAX: 1000,
  INTERESTS_MAX: 15,
  INTEREST_LEN_MAX: 40,
  POST_CONTENT_MAX: 2000,
  HASHTAGS_MAX: 15,
  COMMENT_CONTENT_MAX: 1000,
  COMMUNITY_NAME_MIN: 2,
  COMMUNITY_NAME_MAX: 60,
  COMMUNITY_DESC_MAX: 500,
  COMMUNITY_RULES_MAX: 1000,
  MESSAGE_TEXT_MAX: 2000,
  GROUP_NAME_MIN: 2,
  GROUP_NAME_MAX: 60,
  GROUP_DESC_MAX: 300,
  GROUP_MEMBERS_MAX: 50,
  STORY_CAPTION_MAX: 240,
  REPORT_REASON_MAX: 200,
  REPORT_DETAILS_MAX: 1000,
} as const;

export const USERNAME_REGEX = /^[a-z0-9_]{3,30}$/;
export const SLUG_REGEX = /^[a-z0-9\-]{2,60}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SAFE_MEDIA_URL_REGEX =
  /^(\/api\/media\/[a-zA-Z0-9_.\-]+|\/api\/chat-media\/[a-zA-Z0-9_\-]+\/[a-zA-Z0-9_.\-]+|https:\/\/.+)$/;

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, VALIDATION_LIMITS.USERNAME_MAX);
}

export function isValidUsername(username: string): boolean {
  return USERNAME_REGEX.test(username);
}

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim()) && email.trim().length <= 160;
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  valid: boolean;
  checks: {
    length: boolean;
    upper: boolean;
    lower: boolean;
    number: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
  };
  const passed = Object.values(checks).filter(Boolean).length as 0 | 1 | 2 | 3 | 4;
  const label =
    passed <= 1 ? 'Weak' : passed === 2 ? 'Fair' : passed === 3 ? 'Good' : 'Strong';
  return {
    score: passed,
    label,
    valid: checks.length && checks.upper && checks.lower && checks.number,
    checks,
  };
}

export function sanitizeMediaUrl(url: string): string {
  const trimmed = url.trim().slice(0, VALIDATION_LIMITS.MEDIA_URL_MAX);
  if (!trimmed) return '';
  if (SAFE_MEDIA_URL_REGEX.test(trimmed)) return trimmed;
  return '';
}

export function sanitizeWebsiteUrl(url: string): string {
  const trimmed = url.trim().slice(0, VALIDATION_LIMITS.WEBSITE_MAX);
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`.slice(0, VALIDATION_LIMITS.WEBSITE_MAX);
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]{2,38}/g) || [];
  const unique = Array.from(new Set(matches.map((tag) => tag.slice(1).toLowerCase())));
  return unique.slice(0, VALIDATION_LIMITS.HASHTAGS_MAX);
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@[a-z0-9_]{3,30}/gi) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 10);
}

export function toSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, VALIDATION_LIMITS.COMMUNITY_NAME_MAX);
  return slug.length >= 2 ? slug : `circle-${Date.now().toString(36)}`;
}

export function formatRelativeTime(date: Date | null): string {
  if (!date) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const CURATED_INTERESTS = [
  'Photography',
  'Design & Architecture',
  'Technology',
  'Music & Sound',
  'Film & Cinema',
  'Literature',
  'Culinary Arts',
  'Fitness & Movement',
  'Travel & Culture',
  'Science & Nature',
  'Visual Art',
  'Entrepreneurship',
  'Mindfulness',
  'Gaming',
  'Sustainability',
] as const;

export const COMMUNITY_CATEGORIES = [
  'Technology',
  'Gaming',
  'Students',
  'Music',
  'Everyday Conversations',
  'Life & Experiences',
  'Creative & Design',
  'Books & Writing',
  'Wellness & Sports',
  'General',
] as const;

export function formatReadableError(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!err) return fallback;
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; authInfo?: { emailVerified?: boolean } };
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('permission') && parsed.authInfo?.emailVerified === false) {
          return 'Please verify your email address before continuing.';
        }
        return parsed.error;
      }
    } catch {
      // fall through
    }
  }
  return raw || fallback;
}

