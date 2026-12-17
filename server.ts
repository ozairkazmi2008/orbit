import 'dotenv/config';
import http from 'http';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';
import type { Request, Response } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import type { VerifiedPlayerIdentity } from './server/imposterverseEngine.ts';
import type { RoomVisibility } from './shared/imposterverse.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const CHAT_UPLOADS_DIR = path.resolve(UPLOADS_DIR, 'chat');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(CHAT_UPLOADS_DIR, { recursive: true });

// Load Firebase projectId & firestoreDatabaseId from firebase-applet-config.json (public client config)
interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
  measurementId?: string;
}

function readFirebaseAppletConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
    }
  } catch (err) {
    console.error('Failed to read firebase-applet-config.json:', err);
  }
  return {};
}

function getFirebaseProjectId(): string {
  const parsed = readFirebaseAppletConfig();
  if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
    return parsed.projectId;
  }
  return '';
}

function getFirestoreDatabaseId(): string {
  const parsed = readFirebaseAppletConfig();
  if (parsed.firestoreDatabaseId && parsed.firestoreDatabaseId.trim()) {
    return parsed.firestoreDatabaseId.trim();
  }
  return '(default)';
}

function getGaMeasurementId(): string {
  const envId = (
    process.env.GA_MEASUREMENT_ID ||
    process.env.VITE_GA_MEASUREMENT_ID ||
    ''
  ).trim();
  if (/^G-[A-Z0-9]{4,20}$/i.test(envId)) {
    return envId;
  }
  const fbId = (readFirebaseAppletConfig().measurementId || '').trim();
  if (/^G-[A-Z0-9]{4,20}$/i.test(fbId)) {
    return fbId;
  }
  return '';
}

function injectGaScriptIntoHtml(html: string, measurementId: string): string {
  if (!measurementId || html.includes('googletagmanager.com/gtag/js')) {
    return html;
  }
  const snippet = [
    '    <!-- Google tag (gtag.js) -->',
    `    <script async src="https://www.googletagmanager.com/gtag/js?id=${measurementId}"></script>`,
    '    <script>',
    '      window.dataLayer = window.dataLayer || [];',
    '      function gtag(){dataLayer.push(arguments);}',
    '      window.gtag = gtag;',
    `      window.__ORBIT_GA_MEASUREMENT_ID__ = ${JSON.stringify(measurementId)};`,
    "      gtag('js', new Date());",
    `      gtag('config', ${JSON.stringify(measurementId)}, { send_page_view: false, anonymize_ip: true });`,
    '    </script>',
  ].join('\n');
  return html.replace('</head>', `${snippet}\n  </head>`);
}

const FIREBASE_PROJECT_ID = getFirebaseProjectId();

// Cache Google public certs for Firebase ID token verification
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  try {
    const resp = await fetch(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
      { signal: AbortSignal.timeout(6000) }
    );
    if (!resp.ok) {
      throw new Error(`Failed to fetch Firebase public certificates (${resp.status})`);
    }
    const certs = (await resp.json()) as Record<string, string>;
    const cacheControl = resp.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
    const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
    cachedCerts = certs;
    certsExpiresAt = now + maxAgeMs;
    return certs;
  } catch (err) {
    if (Object.keys(cachedCerts).length > 0) {
      return cachedCerts;
    }
    throw err;
  }
}

interface VerifiedTokenPayload {
  sub: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
  email_verified?: boolean;
  firebase?: {
    sign_in_provider?: string;
  };
  name?: string;
  picture?: string;
  email?: string;
}

function base64UrlDecode(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedTokenPayload> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('Firebase projectId is not configured');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid JWT format');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token algorithm or key ID');
  }
  let certs = await getFirebasePublicCerts(false);
  let cert = certs[header.kid];
  if (!cert) {
    certs = await getFirebasePublicCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error('Unknown signing key');
  }
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = base64UrlDecode(sigB64);
  if (!verifier.verify(cert, signature)) {
    throw new Error('Invalid token signature');
  }
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf-8')) as VerifiedTokenPayload;
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid token audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Invalid token issuer');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (!payload.sub || !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.sub)) {
    throw new Error('Invalid subject');
  }
  const isGoogleSignIn = payload.firebase?.sign_in_provider === 'google.com';
  if (payload.email_verified !== true && !isGoogleSignIn) {
    throw new Error('Email must be verified');
  }
  return payload;
}

const FIRESTORE_DATABASE_ID = getFirestoreDatabaseId();

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
  'video/3gpp': '3gp',
};

const MEDIA_EXT_FALLBACK_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  '3gp': 'video/3gpp',
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  '3gp': 'video/3gpp',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
};

function resolvePublicMediaType(
  rawMime: string,
  rawFileName: string
): { ext: string; normalizedMime: string; mediaType: 'image' | 'video'; maxBytes: number } | null {
  const baseMime = (rawMime || '').split(';')[0].trim().toLowerCase();
  const extFromName = path.extname(rawFileName || '').slice(1).toLowerCase();
  const resolvedMime =
    (MIME_TO_EXT[baseMime] ? baseMime : '') ||
    MEDIA_EXT_FALLBACK_MIME[extFromName] ||
    '';
  const ext = MIME_TO_EXT[resolvedMime];
  if (!ext) return null;
  const mediaType = resolvedMime.startsWith('video/') ? 'video' : 'image';
  return {
    ext,
    normalizedMime: resolvedMime === 'image/jpg' ? 'image/jpeg' : resolvedMime,
    mediaType,
    maxBytes: mediaType === 'video' ? 25 * 1024 * 1024 : 12 * 1024 * 1024,
  };
}

type ChatMediaCategory = 'image' | 'video' | 'voice' | 'document';

interface ChatMediaSpec {
  ext: string;
  category: ChatMediaCategory;
  maxBytes: number;
  normalizedMime: string;
}

const CHAT_MIME_SPECS: Record<string, ChatMediaSpec> = {
  'image/jpeg': { ext: 'jpg', category: 'image', maxBytes: 10 * 1024 * 1024, normalizedMime: 'image/jpeg' },
  'image/jpg': { ext: 'jpg', category: 'image', maxBytes: 10 * 1024 * 1024, normalizedMime: 'image/jpeg' },
  'image/png': { ext: 'png', category: 'image', maxBytes: 10 * 1024 * 1024, normalizedMime: 'image/png' },
  'image/webp': { ext: 'webp', category: 'image', maxBytes: 10 * 1024 * 1024, normalizedMime: 'image/webp' },
  'image/gif': { ext: 'gif', category: 'image', maxBytes: 10 * 1024 * 1024, normalizedMime: 'image/gif' },
  'video/mp4': { ext: 'mp4', category: 'video', maxBytes: 25 * 1024 * 1024, normalizedMime: 'video/mp4' },
  'video/webm': { ext: 'webm', category: 'video', maxBytes: 25 * 1024 * 1024, normalizedMime: 'video/webm' },
  'video/quicktime': { ext: 'mov', category: 'video', maxBytes: 25 * 1024 * 1024, normalizedMime: 'video/quicktime' },
  'video/x-m4v': { ext: 'm4v', category: 'video', maxBytes: 25 * 1024 * 1024, normalizedMime: 'video/x-m4v' },
  'video/3gpp': { ext: '3gp', category: 'video', maxBytes: 25 * 1024 * 1024, normalizedMime: 'video/3gpp' },
  'audio/webm': { ext: 'webm', category: 'voice', maxBytes: 10 * 1024 * 1024, normalizedMime: 'audio/webm' },
  'audio/ogg': { ext: 'ogg', category: 'voice', maxBytes: 10 * 1024 * 1024, normalizedMime: 'audio/ogg' },
  'audio/mp4': { ext: 'm4a', category: 'voice', maxBytes: 10 * 1024 * 1024, normalizedMime: 'audio/mp4' },
  'audio/x-m4a': { ext: 'm4a', category: 'voice', maxBytes: 10 * 1024 * 1024, normalizedMime: 'audio/mp4' },
  'audio/mpeg': { ext: 'mp3', category: 'voice', maxBytes: 10 * 1024 * 1024, normalizedMime: 'audio/mpeg' },
  'audio/wav': { ext: 'wav', category: 'voice', maxBytes: 10 * 1024 * 1024, normalizedMime: 'audio/wav' },
  'application/pdf': { ext: 'pdf', category: 'document', maxBytes: 15 * 1024 * 1024, normalizedMime: 'application/pdf' },
  'application/msword': { ext: 'doc', category: 'document', maxBytes: 15 * 1024 * 1024, normalizedMime: 'application/msword' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: 'docx',
    category: 'document',
    maxBytes: 15 * 1024 * 1024,
    normalizedMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  'application/vnd.ms-excel': { ext: 'xls', category: 'document', maxBytes: 15 * 1024 * 1024, normalizedMime: 'application/vnd.ms-excel' },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    ext: 'xlsx',
    category: 'document',
    maxBytes: 15 * 1024 * 1024,
    normalizedMime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  'application/vnd.ms-powerpoint': { ext: 'ppt', category: 'document', maxBytes: 15 * 1024 * 1024, normalizedMime: 'application/vnd.ms-powerpoint' },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    ext: 'pptx',
    category: 'document',
    maxBytes: 15 * 1024 * 1024,
    normalizedMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  'text/plain': { ext: 'txt', category: 'document', maxBytes: 10 * 1024 * 1024, normalizedMime: 'text/plain' },
  'text/csv': { ext: 'csv', category: 'document', maxBytes: 10 * 1024 * 1024, normalizedMime: 'text/csv' },
  'application/zip': { ext: 'zip', category: 'document', maxBytes: 15 * 1024 * 1024, normalizedMime: 'application/zip' },
  'application/x-zip-compressed': { ext: 'zip', category: 'document', maxBytes: 15 * 1024 * 1024, normalizedMime: 'application/zip' },
};

const DOC_EXT_FALLBACK_MIME: Record<string, string> = {
  ...MEDIA_EXT_FALLBACK_MIME,
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
};

function resolveChatMediaSpec(rawMime: string, rawFileName: string): ChatMediaSpec | null {
  const baseMime = rawMime.split(';')[0].trim().toLowerCase();
  if (CHAT_MIME_SPECS[baseMime]) {
    return CHAT_MIME_SPECS[baseMime];
  }
  const ext = path.extname(rawFileName || '').slice(1).toLowerCase();
  const fallbackMime = DOC_EXT_FALLBACK_MIME[ext];
  if (fallbackMime && CHAT_MIME_SPECS[fallbackMime]) {
    return CHAT_MIME_SPECS[fallbackMime];
  }
  return null;
}

function sanitizeSafeDownloadName(name: string, fallbackExt: string): string {
  const base = path
    .basename(name || `file.${fallbackExt}`)
    .replace(/[\r\n"\\/<>:|?*]/g, '_')
    .trim()
    .slice(0, 140);
  return base || `file.${fallbackExt}`;
}

async function verifyConversationParticipant(
  idToken: string,
  uid: string,
  conversationId: string
): Promise<boolean> {
  if (!FIREBASE_PROJECT_ID || !/^[a-zA-Z0-9_\-]{3,260}$/.test(conversationId)) {
    return false;
  }
  const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents/conversations/${encodeURIComponent(
    conversationId
  )}`;
  try {
    const resp = await fetch(firestoreUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!resp.ok) {
      return false;
    }
    const data = (await resp.json()) as {
      fields?: {
        participantIds?: {
          arrayValue?: {
            values?: Array<{ stringValue?: string }>;
          };
        };
      };
    };
    const values = data.fields?.participantIds?.arrayValue?.values || [];
    return values.some((v) => v.stringValue === uid);
  } catch {
    return false;
  }
}

const verifiedIdentityCache = new Map<
  string,
  { identity: VerifiedPlayerIdentity; expiresAt: number }
>();

async function resolveVerifiedOrbitIdentity(idToken: string): Promise<VerifiedPlayerIdentity> {
  const payload = await verifyFirebaseIdToken(idToken);
  const uid = payload.sub;
  const now = Date.now();
  const cached = verifiedIdentityCache.get(uid);
  if (cached && cached.expiresAt > now) {
    return cached.identity;
  }

  const fallbackName =
    (typeof payload.name === 'string' && payload.name.trim()) ||
    (typeof payload.email === 'string' && payload.email.split('@')[0]) ||
    'Orbit Explorer';
  const fallbackUsername =
    fallbackName.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || `user_${uid.slice(0, 6)}`;
  const fallbackAvatar = typeof payload.picture === 'string' ? payload.picture : '';

  const fallbackIdentity: VerifiedPlayerIdentity = {
    uid,
    displayName: fallbackName,
    username: fallbackUsername,
    avatarUrl: fallbackAvatar,
  };

  if (!FIREBASE_PROJECT_ID) {
    verifiedIdentityCache.set(uid, { identity: fallbackIdentity, expiresAt: now + 45_000 });
    return fallbackIdentity;
  }

  try {
    const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents/users/${encodeURIComponent(uid)}`;
    const resp = await fetch(firestoreUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(2500),
    });
    if (!resp.ok) {
      verifiedIdentityCache.set(uid, { identity: fallbackIdentity, expiresAt: now + 15_000 });
      return fallbackIdentity;
    }
    const data = (await resp.json()) as {
      fields?: {
        displayName?: { stringValue?: string };
        username?: { stringValue?: string };
        avatarUrl?: { stringValue?: string };
      };
    };
    const resolved: VerifiedPlayerIdentity = {
      uid,
      displayName: data.fields?.displayName?.stringValue?.trim() || fallbackName,
      username: data.fields?.username?.stringValue?.trim() || fallbackUsername,
      avatarUrl: data.fields?.avatarUrl?.stringValue?.trim() || fallbackAvatar,
    };
    verifiedIdentityCache.set(uid, { identity: resolved, expiresAt: now + 45_000 });
    return resolved;
  } catch {
    verifiedIdentityCache.set(uid, { identity: fallbackIdentity, expiresAt: now + 15_000 });
    return fallbackIdentity;
  }
}

function isAllowedCorsOrigin(originHeader: string): boolean {
  if (!originHeader) return false;
  try {
    const parsed = new URL(originHeader);
    const host = parsed.hostname.toLowerCase();
    const isHttps = parsed.protocol === 'https:';
    const isLocal =
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (host === 'localhost' || host === '127.0.0.1');
    if (isLocal) return true;

    const appUrl = (process.env.APP_URL || '').trim();
    if (appUrl) {
      try {
        if (new URL(appUrl).origin === parsed.origin) return true;
      } catch {
        // ignore invalid APP_URL
      }
    }

    const extra = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    if (extra.includes(parsed.origin)) return true;

    if (!isHttps) return false;
    return (
      host === 'orbit.dev' ||
      host.endsWith('.orbit.dev') ||
      host === 'orbiting.devs.surf' ||
      host.endsWith('.orbiting.devs.surf') ||
      host.endsWith('.run.app') ||
      host.endsWith('.vercel.app')
    );
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Origin-validated CORS for orbit.dev, orbiting.devs.surf, Vercel, Cloud Run, and localhost
  app.use('/api', (req: Request, res: Response, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (origin && isAllowedCorsOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-Orbit-Mime, X-Orbit-Filename, X-Orbit-Conversation-Id'
      );
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/analytics-config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ measurementId: getGaMeasurementId() });
  });

  app.post(
    '/api/media/upload',
    express.raw({ type: '*/*', limit: '26mb' }),
    async (req: Request, res: Response) => {
      try {
        const authHeader = req.headers.authorization || '';
        const match = authHeader.match(/^Bearer\s+(.+)$/i);
        if (!match) {
          res.status(401).json({ error: 'Authentication required to upload media.' });
          return;
        }
        const tokenPayload = await verifyFirebaseIdToken(match[1]);
        const contentType = String(req.headers['content-type'] || '').toLowerCase();

        let buffer: Buffer;
        let rawMime = '';
        let rawFilename = '';

        if (contentType.includes('application/json')) {
          const rawJsonText = Buffer.isBuffer(req.body) ? req.body.toString('utf-8') : '';
          let parsedJson: { mimeType?: unknown; dataBase64?: unknown; fileName?: unknown } = {};
          try {
            parsedJson = JSON.parse(rawJsonText) as {
              mimeType?: unknown;
              dataBase64?: unknown;
              fileName?: unknown;
            };
          } catch {
            res.status(400).json({ error: 'Invalid JSON upload payload.' });
            return;
          }
          if (typeof parsedJson.mimeType !== 'string' || typeof parsedJson.dataBase64 !== 'string') {
            res.status(400).json({ error: 'Invalid upload payload.' });
            return;
          }
          rawMime = parsedJson.mimeType;
          rawFilename = typeof parsedJson.fileName === 'string' ? parsedJson.fileName : '';
          const cleanBase64 = parsedJson.dataBase64.replace(/^data:[^;]+;base64,/, '');
          buffer = Buffer.from(cleanBase64, 'base64');
        } else {
          rawMime = String(req.headers['x-orbit-mime'] || req.headers['content-type'] || '');
          rawFilename = String(req.headers['x-orbit-filename'] || '');
          try {
            rawFilename = decodeURIComponent(rawFilename);
          } catch {
            // keep original if malformed
          }
          buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        }

        const resolved = resolvePublicMediaType(rawMime, rawFilename);
        if (!resolved) {
          res.status(400).json({
            error: 'Unsupported media format. Use JPEG, PNG, WebP, GIF, MP4, WebM, MOV, M4V, or 3GP.',
          });
          return;
        }

        if (buffer.length === 0) {
          res.status(400).json({ error: 'Uploaded media file is empty.' });
          return;
        }
        if (buffer.length > resolved.maxBytes) {
          const maxMb = Math.round(resolved.maxBytes / (1024 * 1024));
          res.status(400).json({
            error: `${resolved.mediaType === 'video' ? 'Videos' : 'Images'} must be ${maxMb} MB or smaller.`,
          });
          return;
        }

        const safeFileName = `${tokenPayload.sub}_${crypto.randomUUID()}.${resolved.ext}`;
        const destPath = path.resolve(UPLOADS_DIR, safeFileName);
        if (!destPath.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid file destination' });
          return;
        }

        await fs.promises.writeFile(destPath, buffer);
        res.status(201).json({
          url: `/api/media/${safeFileName}`,
          mediaType: resolved.mediaType,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Upload failed';
        const status =
          message.includes('Token') ||
          message.includes('JWT') ||
          message.includes('verified') ||
          message.includes('signature')
            ? 401
            : 400;
        res.status(status).json({ error: message });
      }
    }
  );

  app.get('/api/media/:filename', async (req: Request, res: Response) => {
    const filename = req.params.filename;
    if (!filename || !/^[a-zA-Z0-9_.\-]+$/.test(filename)) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    try {
      await fs.promises.access(targetPath, fs.constants.R_OK);
      const ext = path.extname(filename).slice(1).toLowerCase();
      const contentType = EXT_TO_MIME[ext] || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.sendFile(targetPath);
    } catch {
      res.status(404).json({ error: 'Media not found' });
    }
  });

  // Secure participant-scoped chat multimedia upload (photos, videos, voice notes, documents)
  app.post(
    '/api/chat-media/upload',
    express.raw({ type: '*/*', limit: '26mb' }),
    async (req: Request, res: Response) => {
      try {
        const authHeader = req.headers.authorization || '';
        const match = authHeader.match(/^Bearer\s+(.+)$/i);
        if (!match) {
          res.status(401).json({ error: 'Authentication required' });
          return;
        }
        const idToken = match[1];
        const tokenPayload = await verifyFirebaseIdToken(idToken);

        const conversationId = String(req.headers['x-orbit-conversation-id'] || '').trim();
        if (!/^[a-zA-Z0-9_\-]{3,260}$/.test(conversationId)) {
          res.status(400).json({ error: 'Invalid conversation identifier' });
          return;
        }

        const isParticipant = await verifyConversationParticipant(
          idToken,
          tokenPayload.sub,
          conversationId
        );
        if (!isParticipant) {
          res.status(403).json({ error: 'You are not authorized to upload files to this conversation.' });
          return;
        }

        const rawMime = String(req.headers['x-orbit-mime'] || req.headers['content-type'] || '');
        let rawFilename = String(req.headers['x-orbit-filename'] || '');
        try {
          rawFilename = decodeURIComponent(rawFilename);
        } catch {
          // Keep original string if malformed encoding
        }

        const spec = resolveChatMediaSpec(rawMime, rawFilename);
        if (!spec) {
          res.status(400).json({
            error:
              'Unsupported file type. Allowed: images, GIFs, MP4/WebM/MOV videos, voice audio, PDF, Word, Excel, PowerPoint, TXT, CSV, ZIP.',
          });
          return;
        }

        const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buffer.length === 0) {
          res.status(400).json({ error: 'Uploaded file is empty.' });
          return;
        }
        if (buffer.length > spec.maxBytes) {
          const maxMb = Math.round(spec.maxBytes / (1024 * 1024));
          res.status(400).json({ error: `File exceeds the ${maxMb} MB limit for ${spec.category} uploads.` });
          return;
        }

        const convDir = path.resolve(CHAT_UPLOADS_DIR, conversationId);
        if (!convDir.startsWith(CHAT_UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid conversation storage directory' });
          return;
        }
        await fs.promises.mkdir(convDir, { recursive: true });

        const safeFileName = `${tokenPayload.sub}_${crypto.randomUUID()}.${spec.ext}`;
        const destPath = path.resolve(convDir, safeFileName);
        if (!destPath.startsWith(convDir + path.sep)) {
          res.status(400).json({ error: 'Invalid file destination' });
          return;
        }

        await fs.promises.writeFile(destPath, buffer);
        const cleanDisplayName = sanitizeSafeDownloadName(rawFilename, spec.ext);

        res.status(201).json({
          url: `/api/chat-media/${conversationId}/${safeFileName}`,
          category: spec.category,
          mimeType: spec.normalizedMime,
          fileName: cleanDisplayName,
          size: buffer.length,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Chat upload failed';
        const status =
          message.includes('Token') ||
          message.includes('JWT') ||
          message.includes('verified') ||
          message.includes('signature')
            ? 401
            : 400;
        res.status(status).json({ error: message });
      }
    }
  );

  // Securely copy an authorized chat file when forwarding between conversations
  app.post(
    '/api/chat-media/copy',
    express.json({ limit: '64kb' }),
    async (req: Request, res: Response) => {
      try {
        const authHeader = req.headers.authorization || '';
        const match = authHeader.match(/^Bearer\s+(.+)$/i);
        if (!match) {
          res.status(401).json({ error: 'Authentication required' });
          return;
        }
        const idToken = match[1];
        const tokenPayload = await verifyFirebaseIdToken(idToken);

        const body = req.body as {
          sourceUrl?: unknown;
          targetConversationId?: unknown;
        };
        if (typeof body.sourceUrl !== 'string' || typeof body.targetConversationId !== 'string') {
          res.status(400).json({ error: 'Invalid forward payload' });
          return;
        }

        const urlMatch = body.sourceUrl.match(
          /^\/api\/chat-media\/([a-zA-Z0-9_\-]{3,260})\/([a-zA-Z0-9_.\-]+)$/
        );
        if (!urlMatch || !/^[a-zA-Z0-9_\-]{3,260}$/.test(body.targetConversationId)) {
          res.status(400).json({ error: 'Invalid chat media reference' });
          return;
        }

        const [, sourceConvId, sourceFilename] = urlMatch;
        const targetConvId = body.targetConversationId;

        const [canReadSource, canWriteTarget] = await Promise.all([
          verifyConversationParticipant(idToken, tokenPayload.sub, sourceConvId),
          verifyConversationParticipant(idToken, tokenPayload.sub, targetConvId),
        ]);
        if (!canReadSource || !canWriteTarget) {
          res.status(403).json({ error: 'You are not authorized to forward this file.' });
          return;
        }

        const sourceDir = path.resolve(CHAT_UPLOADS_DIR, sourceConvId);
        const sourcePath = path.resolve(sourceDir, sourceFilename);
        if (
          !sourceDir.startsWith(CHAT_UPLOADS_DIR + path.sep) ||
          !sourcePath.startsWith(sourceDir + path.sep)
        ) {
          res.status(403).json({ error: 'Access denied' });
          return;
        }

        await fs.promises.access(sourcePath, fs.constants.R_OK);
        const ext = path.extname(sourceFilename).slice(1).toLowerCase();
        if (!ext || !EXT_TO_MIME[ext]) {
          res.status(400).json({ error: 'Unsupported forwarded file type' });
          return;
        }

        const targetDir = path.resolve(CHAT_UPLOADS_DIR, targetConvId);
        if (!targetDir.startsWith(CHAT_UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid target directory' });
          return;
        }
        await fs.promises.mkdir(targetDir, { recursive: true });

        const destFilename = `${tokenPayload.sub}_${crypto.randomUUID()}.${ext}`;
        const destPath = path.resolve(targetDir, destFilename);
        if (!destPath.startsWith(targetDir + path.sep)) {
          res.status(400).json({ error: 'Invalid destination path' });
          return;
        }

        await fs.promises.copyFile(sourcePath, destPath);
        res.status(201).json({
          url: `/api/chat-media/${targetConvId}/${destFilename}`,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not forward media';
        res.status(400).json({ error: message });
      }
    }
  );

  // Expire / delete disappearing snap media (participant-verified)
  app.post(
    '/api/chat-media/expire',
    express.json({ limit: '8kb' }),
    async (req: Request, res: Response) => {
      try {
        const authHeader = req.headers.authorization || '';
        const match = authHeader.match(/^Bearer\s+(.+)$/i);
        if (!match) {
          res.status(401).json({ error: 'Authentication required' });
          return;
        }
        const idToken = match[1];
        const tokenPayload = await verifyFirebaseIdToken(idToken);

        const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.trim() : '';
        const parsed = mediaUrl.match(/^\/api\/chat-media\/([a-zA-Z0-9_\-]{3,260})\/([a-zA-Z0-9_.\-]+)$/);
        if (!parsed) {
          res.status(400).json({ error: 'Invalid snap media URL' });
          return;
        }

        const [, convId, filename] = parsed;
        const isParticipant = await verifyConversationParticipant(idToken, tokenPayload.sub, convId);
        if (!isParticipant) {
          res.status(403).json({ error: 'You are not a participant in this conversation' });
          return;
        }

        const convDir = path.resolve(CHAT_UPLOADS_DIR, convId);
        const targetPath = path.resolve(convDir, filename);
        if (
          !convDir.startsWith(CHAT_UPLOADS_DIR + path.sep) ||
          !targetPath.startsWith(convDir + path.sep)
        ) {
          res.status(403).json({ error: 'Invalid path' });
          return;
        }

        await fs.promises.unlink(targetPath).catch((unlinkErr: NodeJS.ErrnoException) => {
          if (unlinkErr.code !== 'ENOENT') throw unlinkErr;
        });
        res.status(200).json({ expired: true });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not expire snap media';
        const status =
          message.includes('Token') || message.includes('JWT') || message.includes('signature')
            ? 401
            : 400;
        res.status(status).json({ error: message });
      }
    }
  );

  // Participant-authorized chat media fetch / download
  app.get('/api/chat-media/:conversationId/:filename', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const match = authHeader.match(/^Bearer\s+(.+)$/i);
      if (!match) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const idToken = match[1];
      const tokenPayload = await verifyFirebaseIdToken(idToken);

      const { conversationId, filename } = req.params;
      if (
        !conversationId ||
        !/^[a-zA-Z0-9_\-]{3,260}$/.test(conversationId) ||
        !filename ||
        !/^[a-zA-Z0-9_.\-]+$/.test(filename)
      ) {
        res.status(400).json({ error: 'Invalid file request' });
        return;
      }

      const isParticipant = await verifyConversationParticipant(
        idToken,
        tokenPayload.sub,
        conversationId
      );
      if (!isParticipant) {
        res.status(403).json({ error: 'You do not have permission to view this file.' });
        return;
      }

      const convDir = path.resolve(CHAT_UPLOADS_DIR, conversationId);
      const targetPath = path.resolve(convDir, filename);
      if (
        !convDir.startsWith(CHAT_UPLOADS_DIR + path.sep) ||
        !targetPath.startsWith(convDir + path.sep)
      ) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      await fs.promises.access(targetPath, fs.constants.R_OK);
      const ext = path.extname(filename).slice(1).toLowerCase();
      const contentType = EXT_TO_MIME[ext] || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      if (req.query.download === '1') {
        const requestedName = sanitizeSafeDownloadName(
          String(req.query.name || filename),
          ext || 'bin'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${requestedName}"`);
      }
      res.sendFile(targetPath);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (
        message.includes('Token') ||
        message.includes('JWT') ||
        message.includes('verified') ||
        message.includes('signature')
      ) {
        res.status(401).json({ error: message });
        return;
      }
      res.status(404).json({ error: 'File not found' });
    }
  });

  // ---- ORBIT GAMING / IMPOSTERVERSE AUTHORITATIVE SERVER ----
  const distDir = path.resolve(__dirname, 'dist');
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' &&
      fs.existsSync(path.resolve(distDir, 'index.html')));

  const builtEnginePath = path.resolve(distDir, 'server', 'imposterverseEngine.mjs');
  const engineImportUrl =
    isProduction && fs.existsSync(builtEnginePath)
      ? pathToFileURL(builtEnginePath).href
      : './server/imposterverseEngine.ts';
  const { GameActionError, ImposterverseEngine } = (await import(
    engineImportUrl
  )) as typeof import('./server/imposterverseEngine.ts');

  const builtLiveEnginePath = path.resolve(distDir, 'server', 'liveRoomsEngine.mjs');
  const liveEngineImportUrl =
    isProduction && fs.existsSync(builtLiveEnginePath)
      ? pathToFileURL(builtLiveEnginePath).href
      : './server/liveRoomsEngine.ts';
  const { LiveRoomsEngine } = (await import(
    liveEngineImportUrl
  )) as typeof import('./server/liveRoomsEngine.ts');

  const userSockets = new Map<string, Set<WebSocket>>();
  const liveUserSockets = new Map<string, Set<WebSocket>>();
  const sendWsJson = (ws: WebSocket, event: string, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ event, payload }));
    }
  };

  const gameEngine = new ImposterverseEngine({
    sendToUser: (uid, event, payload) => {
      const sockets = userSockets.get(uid);
      if (!sockets) return;
      for (const sock of sockets) {
        sendWsJson(sock, event, payload);
      }
    },
    sendToRoom: (room, eventBuilder) => {
      for (const p of room.players.values()) {
        if (!p.connected) continue;
        const { event, payload } = eventBuilder(p.uid);
        const sockets = userSockets.get(p.uid);
        if (!sockets) continue;
        for (const sock of sockets) {
          sendWsJson(sock, event, payload);
        }
      }
    },
  });

  const liveEngine = new LiveRoomsEngine({
    sendToUser: (uid, event, payload) => {
      const sockets = liveUserSockets.get(uid);
      if (!sockets) return;
      for (const sock of sockets) {
        sendWsJson(sock, event, payload);
      }
    },
    broadcastRoomList: (rooms) => {
      for (const sockets of liveUserSockets.values()) {
        for (const sock of sockets) {
          sendWsJson(sock, 'live:rooms', { rooms });
        }
      }
    },
  });

  app.get('/api/live/rooms', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ rooms: liveEngine.getPublicRooms() });
  });

  const requireGamingAuth = async (req: Request): Promise<VerifiedPlayerIdentity> => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      throw new GameActionError('UNAUTHORIZED', 'Authentication required.');
    }
    return resolveVerifiedOrbitIdentity(match[1]);
  };

  const sendGamingHttpError = (res: Response, err: unknown) => {
    if (err instanceof GameActionError) {
      const statusMap: Record<string, number> = {
        UNAUTHORIZED: 401,
        FORBIDDEN: 403,
        KICKED: 403,
        INVALID_CODE: 404,
        ROOM_EXPIRED: 410,
        ROOM_FULL: 409,
        GAME_ALREADY_STARTED: 409,
        ALREADY_IN_ROOM: 409,
        ACTIVE_MATCH_EXISTS: 409,
      };
      res.status(statusMap[err.code] || 400).json({ code: err.code, error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : 'Gaming request failed.';
    const isAuthErr =
      message.includes('Token') ||
      message.includes('JWT') ||
      message.includes('verified') ||
      message.includes('signature') ||
      message.includes('audience') ||
      message.includes('issuer');
    res.status(isAuthErr ? 401 : 400).json({
      code: isAuthErr ? 'UNAUTHORIZED' : 'BAD_REQUEST',
      error: message,
    });
  };

  app.get('/api/gaming/rooms', async (req: Request, res: Response) => {
    try {
      await requireGamingAuth(req);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ rooms: gameEngine.getPublicRooms() });
    } catch (err) {
      sendGamingHttpError(res, err);
    }
  });

  app.get('/api/gaming/my-session', async (req: Request, res: Response) => {
    try {
      const identity = await requireGamingAuth(req);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        session: gameEngine.getUserActiveRoomSummary(identity.uid),
        state: gameEngine.getClientStateForUser(identity.uid),
      });
    } catch (err) {
      sendGamingHttpError(res, err);
    }
  });

  app.post(
    '/api/gaming/rooms/create',
    express.json({ limit: '16kb' }),
    async (req: Request, res: Response) => {
      try {
        const identity = await requireGamingAuth(req);
        const body = (req.body || {}) as {
          roomName?: unknown;
          visibility?: unknown;
          maxPlayers?: unknown;
        };
        const visibility: RoomVisibility = body.visibility === 'public' ? 'public' : 'private';
        const state = gameEngine.createRoom(identity, {
          roomName: typeof body.roomName === 'string' ? body.roomName : '',
          visibility,
          maxPlayers: typeof body.maxPlayers === 'number' ? body.maxPlayers : 0,
        });
        res.status(201).json({ state });
      } catch (err) {
        sendGamingHttpError(res, err);
      }
    }
  );

  app.post(
    '/api/gaming/rooms/join',
    express.json({ limit: '16kb' }),
    async (req: Request, res: Response) => {
      try {
        const identity = await requireGamingAuth(req);
        const body = (req.body || {}) as { code?: unknown; roomId?: unknown };
        if (typeof body.code === 'string' && body.code.trim()) {
          const state = gameEngine.joinRoomByCode(identity, body.code);
          res.json({ state });
          return;
        }
        if (typeof body.roomId === 'string' && body.roomId.trim()) {
          const state = gameEngine.joinRoomById(identity, body.roomId.trim());
          res.json({ state });
          return;
        }
        throw new GameActionError('INVALID_CODE', 'Provide a room invitation code or public room ID.');
      } catch (err) {
        sendGamingHttpError(res, err);
      }
    }
  );

  app.post('/api/gaming/rooms/leave', async (req: Request, res: Response) => {
    try {
      const identity = await requireGamingAuth(req);
      gameEngine.leaveRoom(identity.uid);
      res.json({ ok: true });
    } catch (err) {
      sendGamingHttpError(res, err);
    }
  });

  app.get('/api/gaming/state', async (req: Request, res: Response) => {
    try {
      const identity = await requireGamingAuth(req);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ state: gameEngine.getClientStateForUser(identity.uid) });
    } catch (err) {
      sendGamingHttpError(res, err);
    }
  });

  app.post(
    '/api/gaming/action',
    express.json({ limit: '16kb' }),
    async (req: Request, res: Response) => {
      try {
        const identity = await requireGamingAuth(req);
        const body = (req.body || {}) as {
          event?: unknown;
          payload?: Record<string, unknown>;
        };
        const event = typeof body.event === 'string' ? body.event : '';
        if (!event) {
          throw new GameActionError('UNKNOWN_EVENT', 'Missing game action event.');
        }
        const payload =
          body.payload && typeof body.payload === 'object' ? body.payload : {};
        const result = gameEngine.dispatchPlayerAction(identity.uid, event, payload);
        res.setHeader('Cache-Control', 'no-store');
        res.json({ ok: true, left: Boolean(result.left), state: result.state });
      } catch (err) {
        sendGamingHttpError(res, err);
      }
    }
  );

  // Monetag Ad Monetization service worker (root scope & verification)
  app.get(['/sw.js', '/assets/aistudio/sw_fdd68c34.js'], (_req: Request, res: Response, next) => {
    const candidates = [
      path.resolve(__dirname, 'public', 'assets', 'aistudio', 'sw_fdd68c34.js'),
      path.resolve(__dirname, 'public', 'sw.js'),
      path.resolve(__dirname, 'dist', 'sw.js'),
    ];
    const swFile = candidates.find((p) => fs.existsSync(p));
    if (!swFile) {
      return next();
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Service-Worker-Allowed', '/');
    res.sendFile(swFile);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.use('*', async (req: Request, res: Response, next) => {
      const reqPath = req.path || '/';
      if (
        req.method !== 'GET' ||
        reqPath.startsWith('/api/') ||
        (reqPath !== '/index.html' && /\.[a-z0-9]{1,8}$/i.test(reqPath))
      ) {
        return next();
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(indexPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        const gaId = getGaMeasurementId();
        res
          .status(200)
          .set({ 'Content-Type': 'text/html' })
          .end(gaId ? injectGaScriptIntoHtml(html, gaId) : html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.resolve(distDir, 'index.html');
      try {
        const html = fs.readFileSync(indexPath, 'utf-8');
        const gaId = getGaMeasurementId();
        res.type('html').send(gaId ? injectGaScriptIntoHtml(html, gaId) : html);
      } catch {
        res.sendFile(indexPath);
      }
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const liveWss = new WebSocketServer({ noServer: true });

  interface AuthedSocket extends WebSocket {
    orbitUid?: string;
    orbitIdentity?: VerifiedPlayerIdentity;
    isAlive?: boolean;
  }

  const wsHeartbeat = setInterval(() => {
    wss.clients.forEach((client) => {
      const sock = client as AuthedSocket;
      if (sock.isAlive === false) {
        sock.terminate();
        return;
      }
      sock.isAlive = false;
      sock.ping();
    });
    liveWss.clients.forEach((client) => {
      const sock = client as AuthedSocket;
      if (sock.isAlive === false) {
        sock.terminate();
        return;
      }
      sock.isAlive = false;
      sock.ping();
    });
  }, 25_000);

  wss.on('close', () => {
    clearInterval(wsHeartbeat);
    gameEngine.destroy();
  });

  httpServer.on('upgrade', (req, socket, head) => {
    const reqUrl = (req.url || '').split('?')[0];
    const wsOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (wsOrigin && !isAllowedCorsOrigin(wsOrigin)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    if (reqUrl === '/ws/imposterverse') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws);
      });
      return;
    }
    if (reqUrl === '/ws/live') {
      liveWss.handleUpgrade(req, socket, head, (ws) => {
        liveWss.emit('connection', ws);
      });
      return;
    }
  });

  wss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as AuthedSocket;
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    ws.on('error', () => {
      // Prevent unhandled socket errors from terminating the process
    });

    const authTimeout = setTimeout(() => {
      if (!ws.orbitUid && ws.readyState === WebSocket.OPEN) {
        sendWsJson(ws, 'game:error', {
          code: 'UNAUTHORIZED',
          message: 'Authentication timeout.',
        });
        ws.close(4001, 'Unauthorized');
      }
    }, 20_000);

    ws.on('message', async (rawBuf) => {
      ws.isAlive = true;
      let msg: { event?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(rawBuf.toString('utf-8')) as {
          event?: string;
          payload?: Record<string, unknown>;
        };
      } catch {
        sendWsJson(ws, 'game:error', { code: 'BAD_PAYLOAD', message: 'Invalid JSON frame.' });
        return;
      }

      const event = typeof msg.event === 'string' ? msg.event : '';
      const payload = (msg.payload && typeof msg.payload === 'object' ? msg.payload : {}) as Record<
        string,
        unknown
      >;

      if (event === 'ping') {
        if (ws.orbitUid) {
          gameEngine.touchPlayer(ws.orbitUid);
        }
        sendWsJson(ws, 'pong', { serverTime: Date.now() });
        return;
      }

      if (event === 'auth') {
        const token = typeof payload.token === 'string' ? payload.token.trim() : '';
        if (!token) {
          sendWsJson(ws, 'game:error', { code: 'UNAUTHORIZED', message: 'Missing auth token.' });
          return;
        }
        try {
          const identity = await resolveVerifiedOrbitIdentity(token);
          clearTimeout(authTimeout);
          ws.orbitUid = identity.uid;
          let set = userSockets.get(identity.uid);
          if (!set) {
            set = new Set<WebSocket>();
            userSockets.set(identity.uid, set);
          }
          set.add(ws);
          const state = gameEngine.handleSocketConnected(identity);
          sendWsJson(ws, 'auth:ok', {
            uid: identity.uid,
            state,
          });
        } catch (err) {
          sendWsJson(ws, 'game:error', {
            code: 'UNAUTHORIZED',
            message: err instanceof Error ? err.message : 'Authentication failed.',
          });
        }
        return;
      }

      if (!ws.orbitUid) {
        sendWsJson(ws, 'game:error', {
          code: 'UNAUTHORIZED',
          message: 'Authenticate before sending game actions.',
        });
        return;
      }

      const uid = ws.orbitUid;
      try {
        const result = gameEngine.dispatchPlayerAction(uid, event, payload);
        if (event === 'room:state') {
          sendWsJson(ws, 'room:state', result.state);
        } else if (event === 'room:leave') {
          sendWsJson(ws, 'room:closed', { roomId: '', reason: 'You left the room.' });
        }
      } catch (err) {
        if (err instanceof GameActionError) {
          sendWsJson(ws, 'game:error', { code: err.code, message: err.message });
        } else {
          sendWsJson(ws, 'game:error', {
            code: 'ACTION_FAILED',
            message: err instanceof Error ? err.message : 'Game action failed.',
          });
        }
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      if (!ws.orbitUid) return;
      const uid = ws.orbitUid;
      const set = userSockets.get(uid);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          userSockets.delete(uid);
          gameEngine.handleSocketDisconnected(uid);
        }
      }
    });
  });

  liveWss.on('connection', (rawWs: WebSocket) => {
    const ws = rawWs as AuthedSocket;
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    ws.on('error', () => {
      // Prevent unhandled socket errors from terminating the process
    });

    const authTimeout = setTimeout(() => {
      if (!ws.orbitUid && ws.readyState === WebSocket.OPEN) {
        sendWsJson(ws, 'live:error', {
          code: 'UNAUTHORIZED',
          message: 'Authentication timeout.',
        });
        ws.close(4001, 'Unauthorized');
      }
    }, 20_000);

    ws.on('message', async (rawBuf) => {
      ws.isAlive = true;
      let msg: { event?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(rawBuf.toString('utf-8')) as {
          event?: string;
          payload?: Record<string, unknown>;
        };
      } catch {
        sendWsJson(ws, 'live:error', { code: 'BAD_PAYLOAD', message: 'Invalid JSON frame.' });
        return;
      }

      const event = typeof msg.event === 'string' ? msg.event : '';
      const payload = (msg.payload && typeof msg.payload === 'object' ? msg.payload : {}) as Record<
        string,
        unknown
      >;

      if (event === 'ping') {
        sendWsJson(ws, 'pong', { serverTime: Date.now() });
        return;
      }

      if (event === 'auth') {
        const token = typeof payload.token === 'string' ? payload.token.trim() : '';
        if (!token) {
          sendWsJson(ws, 'live:error', { code: 'UNAUTHORIZED', message: 'Missing auth token.' });
          return;
        }
        try {
          const identity = await resolveVerifiedOrbitIdentity(token);
          clearTimeout(authTimeout);
          ws.orbitUid = identity.uid;
          ws.orbitIdentity = identity;
          let set = liveUserSockets.get(identity.uid);
          if (!set) {
            set = new Set<WebSocket>();
            liveUserSockets.set(identity.uid, set);
          }
          set.add(ws);
          sendWsJson(ws, 'auth:ok', {
            uid: identity.uid,
            rooms: liveEngine.getPublicRooms(),
          });
        } catch (err) {
          sendWsJson(ws, 'live:error', {
            code: 'UNAUTHORIZED',
            message: err instanceof Error ? err.message : 'Authentication failed.',
          });
        }
        return;
      }

      if (!ws.orbitUid || !ws.orbitIdentity) {
        sendWsJson(ws, 'live:error', {
          code: 'UNAUTHORIZED',
          message: 'Authenticate before joining live rooms.',
        });
        return;
      }

      const identity = ws.orbitIdentity;

      try {
        if (event === 'live:list') {
          sendWsJson(ws, 'live:rooms', { rooms: liveEngine.getPublicRooms() });
          return;
        }

        if (event === 'live:create') {
          const title = typeof payload.title === 'string' ? payload.title : '';
          const topic = typeof payload.topic === 'string' ? payload.topic : '';
          const mode = payload.mode === 'audio_only' ? 'audio_only' : 'audio_video';
          liveEngine.createRoom({
            uid: identity.uid,
            displayName: identity.displayName,
            username: identity.username,
            avatarUrl: identity.avatarUrl,
            title,
            topic,
            mode,
            micMuted: Boolean(payload.micMuted),
            camEnabled: payload.camEnabled !== false,
            audioOnly: Boolean(payload.audioOnly) || mode === 'audio_only',
          });
          return;
        }

        if (event === 'live:join') {
          const roomId = typeof payload.roomId === 'string' ? payload.roomId.trim() : '';
          if (!roomId) throw new Error('Missing room ID.');
          liveEngine.joinRoom({
            roomId,
            uid: identity.uid,
            displayName: identity.displayName,
            username: identity.username,
            avatarUrl: identity.avatarUrl,
            micMuted: Boolean(payload.micMuted),
            camEnabled: payload.camEnabled !== false,
            audioOnly: Boolean(payload.audioOnly),
          });
          return;
        }

        if (event === 'live:leave') {
          liveEngine.leaveRoom(identity.uid);
          return;
        }

        if (event === 'live:media_state') {
          liveEngine.updateMediaState(identity.uid, {
            micMuted: typeof payload.micMuted === 'boolean' ? payload.micMuted : undefined,
            camEnabled: typeof payload.camEnabled === 'boolean' ? payload.camEnabled : undefined,
            audioOnly: typeof payload.audioOnly === 'boolean' ? payload.audioOnly : undefined,
          });
          return;
        }

        if (event === 'live:chat') {
          const text = typeof payload.text === 'string' ? payload.text : '';
          liveEngine.sendRoomChat(identity.uid, text);
          return;
        }

        if (
          event === 'live:rtc_offer' ||
          event === 'live:rtc_answer' ||
          event === 'live:rtc_ice'
        ) {
          const toUid = typeof payload.toUid === 'string' ? payload.toUid.trim() : '';
          if (!toUid) return;
          liveEngine.relaySignal({
            fromUid: identity.uid,
            toUid,
            event,
            data: payload.data,
          });
          return;
        }
      } catch (err) {
        sendWsJson(ws, 'live:error', {
          code: 'LIVE_ACTION_FAILED',
          message: err instanceof Error ? err.message : 'Live room action failed.',
        });
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      if (!ws.orbitUid) return;
      const uid = ws.orbitUid;
      const set = liveUserSockets.get(uid);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          liveUserSockets.delete(uid);
          liveEngine.leaveRoom(uid);
        }
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ORBIT server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
