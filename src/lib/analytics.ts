import firebaseConfig from '../../firebase-applet-config.json';
import { resolveApiUrl } from './validation';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __ORBIT_GA_MEASUREMENT_ID__?: string;
  }
}

const GA_ID_PATTERN = /^G-[A-Z0-9]{4,20}$/i;

function isValidMeasurementId(id: unknown): id is string {
  return typeof id === 'string' && GA_ID_PATTERN.test(id.trim());
}

let resolvedMeasurementId = '';
let initialized = false;
let initPromise: Promise<string> | null = null;
let lastTrackedRoute = '';
const pendingQueue: Array<() => void> = [];

function getSyncMeasurementId(): string {
  if (typeof window !== 'undefined' && isValidMeasurementId(window.__ORBIT_GA_MEASUREMENT_ID__)) {
    return window.__ORBIT_GA_MEASUREMENT_ID__.trim();
  }
  const envId = import.meta.env.VITE_GA_MEASUREMENT_ID;
  if (isValidMeasurementId(envId)) {
    return envId.trim();
  }
  const fbId = (firebaseConfig as { measurementId?: string }).measurementId;
  if (isValidMeasurementId(fbId)) {
    return fbId.trim();
  }
  return '';
}

function ensureGtagStub(): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      // GA4 gtag.js requires the native Arguments object in dataLayer, not a spread Array
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
  }
}

function loadGtagScript(measurementId: string): void {
  if (typeof document === 'undefined' || !isValidMeasurementId(measurementId)) return;
  const scriptSrc = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  const alreadyLoaded = Array.from(document.querySelectorAll('script[src]')).some((el) =>
    el.getAttribute('src')?.includes(`googletagmanager.com/gtag/js?id=${measurementId}`)
  );

  ensureGtagStub();

  if (!alreadyLoaded) {
    const script = document.createElement('script');
    script.async = true;
    script.src = scriptSrc;
    document.head.appendChild(script);
    window.gtag?.('js', new Date());
    window.gtag?.('config', measurementId, {
      send_page_view: false,
      anonymize_ip: true,
    });
  } else if (!window.__ORBIT_GA_MEASUREMENT_ID__) {
    window.gtag?.('config', measurementId, {
      send_page_view: false,
      anonymize_ip: true,
    });
  }

  window.__ORBIT_GA_MEASUREMENT_ID__ = measurementId;
}

function flushQueue(): void {
  while (pendingQueue.length > 0) {
    const fn = pendingQueue.shift();
    try {
      fn?.();
    } catch {
      // Never let analytics failures disrupt app behavior
    }
  }
}

export async function initAnalytics(): Promise<string> {
  if (typeof window === 'undefined') return '';
  if (initialized) return resolvedMeasurementId;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    let id = getSyncMeasurementId();
    if (!id) {
      try {
        const resp = await fetch(resolveApiUrl('/api/analytics-config'));
        if (resp.ok) {
          const data = (await resp.json()) as { measurementId?: string };
          if (isValidMeasurementId(data.measurementId)) {
            id = data.measurementId.trim();
          }
        }
      } catch {
        // Ignore network errors for optional runtime config
      }
    }

    resolvedMeasurementId = id;
    initialized = true;

    if (id) {
      loadGtagScript(id);
      flushQueue();
    } else {
      pendingQueue.length = 0;
    }

    return id;
  })();

  return initPromise;
}

function runWithGtag(callback: () => void): void {
  if (typeof window === 'undefined') return;
  if (initialized) {
    if (!resolvedMeasurementId) return;
    try {
      callback();
    } catch {
      // Non-fatal
    }
    return;
  }

  const syncId = getSyncMeasurementId();
  if (syncId) {
    resolvedMeasurementId = syncId;
    initialized = true;
    loadGtagScript(syncId);
    try {
      callback();
    } catch {
      // Non-fatal
    }
    return;
  }

  pendingQueue.push(callback);
  void initAnalytics();
}

export function setAnalyticsUserId(uid: string | null): void {
  runWithGtag(() => {
    if (!resolvedMeasurementId) return;
    if (uid) {
      window.gtag?.('config', resolvedMeasurementId, {
        user_id: uid,
        send_page_view: false,
      });
    } else {
      window.gtag?.('set', { user_id: null });
    }
  });
}

export function trackPageView(pagePath: string, pageTitle: string): void {
  const cleanPath = pagePath.startsWith('/') ? pagePath : `/${pagePath}`;
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const fullPath = `${cleanPath}${search}`;
  if (fullPath === lastTrackedRoute) return;
  lastTrackedRoute = fullPath;

  runWithGtag(() => {
    if (!resolvedMeasurementId) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://orbiting.devs.surf';
    window.gtag?.('event', 'page_view', {
      send_to: resolvedMeasurementId,
      page_title: pageTitle,
      page_path: fullPath,
      page_location: `${origin}${fullPath}`,
    });
  });
}

export function trackEvent(
  eventName: string,
  params: Record<string, string | number | boolean> = {}
): void {
  runWithGtag(() => {
    if (!resolvedMeasurementId) return;
    window.gtag?.('event', eventName, {
      send_to: resolvedMeasurementId,
      ...params,
    });
  });
}

export function isAnalyticsConfigured(): boolean {
  return Boolean(resolvedMeasurementId || getSyncMeasurementId());
}
