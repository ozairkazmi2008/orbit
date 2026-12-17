import { auth } from './firebase';
import { resolveApiUrl } from './validation';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'video/3gpp',
]);

const EXT_TO_UPLOAD_MIME: Record<string, { mime: string; kind: 'image' | 'video' }> = {
  jpg: { mime: 'image/jpeg', kind: 'image' },
  jpeg: { mime: 'image/jpeg', kind: 'image' },
  png: { mime: 'image/png', kind: 'image' },
  webp: { mime: 'image/webp', kind: 'image' },
  gif: { mime: 'image/gif', kind: 'image' },
  mp4: { mime: 'video/mp4', kind: 'video' },
  webm: { mime: 'video/webm', kind: 'video' },
  mov: { mime: 'video/quicktime', kind: 'video' },
  m4v: { mime: 'video/x-m4v', kind: 'video' },
  '3gp': { mime: 'video/3gpp', kind: 'video' },
};

const ALLOWED_CHAT_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_CHAT_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'video/3gpp',
]);
const ALLOWED_CHAT_AUDIO_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/wav',
]);
const ALLOWED_CHAT_DOC_EXTS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'csv',
  'zip',
]);
const ALLOWED_CHAT_DOC_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed',
]);

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const MAX_CHAT_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_CHAT_VIDEO_BYTES = 25 * 1024 * 1024;
const MAX_CHAT_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_CHAT_DOC_BYTES = 15 * 1024 * 1024;

export function detectUploadMediaKind(
  file: Pick<File, 'type' | 'name'>
): { mediaType: 'image' | 'video'; mimeType: string } | null {
  const baseMime = (file.type || '').split(';')[0].trim().toLowerCase();
  if (ALLOWED_IMAGE_TYPES.has(baseMime)) {
    return { mediaType: 'image', mimeType: baseMime === 'image/jpg' ? 'image/jpeg' : baseMime };
  }
  if (ALLOWED_VIDEO_TYPES.has(baseMime)) {
    return { mediaType: 'video', mimeType: baseMime };
  }
  const ext = (file.name || '').includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
  const inferred = EXT_TO_UPLOAD_MIME[ext];
  if (inferred) {
    return { mediaType: inferred.kind, mimeType: inferred.mime };
  }
  return null;
}

async function compressImageToBlobIfNeeded(
  file: File,
  resolvedMime: string,
  maxDim = 1600
): Promise<{ blob: Blob; mimeType: string; fileName: string }> {
  if (resolvedMime === 'image/gif' || file.size <= 900 * 1024) {
    return { blob: file, mimeType: resolvedMime, fileName: file.name || 'image' };
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ blob: file, mimeType: resolvedMime, fileName: file.name || 'image' });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outputMime = resolvedMime === 'image/png' ? 'image/png' : 'image/jpeg';
      canvas.toBlob(
        (compressed) => {
          if (!compressed || compressed.size >= file.size) {
            resolve({ blob: file, mimeType: resolvedMime, fileName: file.name || 'image' });
            return;
          }
          resolve({
            blob: compressed,
            mimeType: outputMime,
            fileName: file.name || (outputMime === 'image/png' ? 'image.png' : 'image.jpg'),
          });
        },
        outputMime,
        0.86
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      // Fallback to raw file upload so server validation handles or reports cleanly
      resolve({ blob: file, mimeType: resolvedMime, fileName: file.name || 'image' });
    };
    img.src = objectUrl;
  });
}

export async function uploadOrbitMedia(
  file: File,
  options?: { onProgress?: (percent: number) => void }
): Promise<{ url: string; mediaType: 'image' | 'video' }> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('Please sign in to a registered ORBIT account to upload media.');
  }
  if (!user.emailVerified && !user.providerData.some((p) => p.providerId === 'google.com')) {
    throw new Error('Please verify your email address before uploading media.');
  }

  if (file.size <= 0) {
    throw new Error('Selected file is empty.');
  }

  const detected = detectUploadMediaKind(file);
  if (!detected) {
    throw new Error('Supported formats: JPEG, PNG, WebP, GIF, MP4, WebM, MOV, M4V, and 3GP.');
  }

  if (detected.mediaType === 'video' && file.size > MAX_VIDEO_BYTES) {
    throw new Error('Videos must be 25 MB or smaller.');
  }

  options?.onProgress?.(4);
  const uploadTarget =
    detected.mediaType === 'image'
      ? await compressImageToBlobIfNeeded(file, detected.mimeType)
      : { blob: file, mimeType: detected.mimeType, fileName: file.name || 'video.mp4' };

  if (detected.mediaType === 'image' && uploadTarget.blob.size > MAX_IMAGE_BYTES) {
    throw new Error('Images must be 12 MB or smaller.');
  }

  const idToken = await user.getIdToken();

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', resolveApiUrl('/api/media/upload'));
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('x-orbit-mime', uploadTarget.mimeType);
    xhr.setRequestHeader('x-orbit-filename', encodeURIComponent(uploadTarget.fileName));

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(98, Math.max(5, Math.round((ev.loaded / ev.total) * 100)));
        options?.onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          options?.onProgress?.(100);
          const parsed = JSON.parse(xhr.responseText) as {
            url: string;
            mediaType: 'image' | 'video';
          };
          resolve(parsed);
        } catch {
          reject(new Error('Invalid upload response from server.'));
        }
      } else {
        try {
          const errBody = JSON.parse(xhr.responseText) as { error?: string };
          reject(new Error(errBody.error || `Media upload failed (${xhr.status}).`));
        } catch {
          reject(new Error(`Media upload failed (${xhr.status}).`));
        }
      }
    };

    xhr.onerror = () =>
      reject(new Error('Network error during upload. Check your connection and retry.'));
    xhr.onabort = () => reject(new Error('Media upload canceled.'));
    xhr.send(uploadTarget.blob);
  });
}

export type ChatUploadCategory = 'image' | 'video' | 'voice' | 'document';

export interface ChatUploadResult {
  url: string;
  category: ChatUploadCategory;
  mimeType: string;
  fileName: string;
  size: number;
}

export function validateChatUploadFile(
  file: Blob & { name?: string },
  explicitCategory?: ChatUploadCategory
): { category: ChatUploadCategory; mimeType: string; fileName: string } {
  const fileName = file.name || (explicitCategory === 'voice' ? 'voice-message.webm' : 'attachment');
  const baseMime = (file.type || '').split(';')[0].trim().toLowerCase();
  const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
  const inferred = EXT_TO_UPLOAD_MIME[ext];

  if (file.size <= 0) {
    throw new Error('Selected file is empty.');
  }

  if (ALLOWED_CHAT_IMAGE_TYPES.has(baseMime) || (!baseMime && inferred?.kind === 'image')) {
    if (file.size > MAX_CHAT_IMAGE_BYTES) {
      throw new Error('Images and GIFs must be 10 MB or smaller.');
    }
    return {
      category: 'image',
      mimeType: baseMime || inferred?.mime || 'image/jpeg',
      fileName,
    };
  }

  if (ALLOWED_CHAT_VIDEO_TYPES.has(baseMime) || (!baseMime && inferred?.kind === 'video')) {
    if (file.size > MAX_CHAT_VIDEO_BYTES) {
      throw new Error('Videos must be 25 MB or smaller.');
    }
    return {
      category: 'video',
      mimeType: baseMime || inferred?.mime || 'video/mp4',
      fileName,
    };
  }

  if (ALLOWED_CHAT_AUDIO_TYPES.has(baseMime) || explicitCategory === 'voice') {
    if (file.size > MAX_CHAT_AUDIO_BYTES) {
      throw new Error('Voice and audio files must be 10 MB or smaller.');
    }
    return { category: 'voice', mimeType: baseMime || 'audio/webm', fileName };
  }

  if (ALLOWED_CHAT_DOC_MIMES.has(baseMime) || ALLOWED_CHAT_DOC_EXTS.has(ext)) {
    if (file.size > MAX_CHAT_DOC_BYTES) {
      throw new Error('Documents must be 15 MB or smaller.');
    }
    return { category: 'document', mimeType: baseMime || 'application/octet-stream', fileName };
  }

  throw new Error(
    'Unsupported file type. Send images, GIFs, videos (MP4/WebM/MOV/M4V), voice audio, PDF, Word, Excel, PowerPoint, TXT, CSV, or ZIP.'
  );
}

export async function uploadOrbitChatMedia(params: {
  file: Blob & { name?: string };
  conversationId: string;
  explicitCategory?: ChatUploadCategory;
  onProgress?: (percent: number) => void;
}): Promise<ChatUploadResult> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('Please sign in to upload files.');
  }

  const validated = validateChatUploadFile(params.file, params.explicitCategory);
  const idToken = await user.getIdToken();

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', resolveApiUrl('/api/chat-media/upload'));
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.setRequestHeader('x-orbit-conversation-id', params.conversationId);
    xhr.setRequestHeader('x-orbit-mime', validated.mimeType);
    xhr.setRequestHeader('x-orbit-filename', encodeURIComponent(validated.fileName));
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
        params.onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          params.onProgress?.(100);
          const parsed = JSON.parse(xhr.responseText) as ChatUploadResult;
          resolve(parsed);
        } catch {
          reject(new Error('Invalid upload response from server.'));
        }
      } else {
        try {
          const err = JSON.parse(xhr.responseText) as { error?: string };
          reject(new Error(err.error || 'Upload failed.'));
        } catch {
          reject(new Error(`Upload failed (${xhr.status}).`));
        }
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.onabort = () => reject(new Error('Upload canceled.'));
    xhr.send(params.file);
  });
}

export async function copyChatMediaForForward(
  sourceUrl: string,
  targetConversationId: string
): Promise<string> {
  if (!sourceUrl.startsWith('/api/chat-media/')) {
    return sourceUrl;
  }
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('Please sign in to forward media.');
  }
  const idToken = await user.getIdToken();
  const res = await fetch(resolveApiUrl('/api/chat-media/copy'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ sourceUrl, targetConversationId }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to forward media attachment.');
  }
  const data = (await res.json()) as { url: string };
  return data.url;
}

const authorizedBlobCache = new Map<string, string>();
const authorizedInflight = new Map<string, Promise<string>>();

export async function fetchAuthorizedChatMediaUrl(
  mediaUrl: string,
  forceRefresh = false
): Promise<string> {
  if (!mediaUrl.startsWith('/api/chat-media/')) {
    return mediaUrl;
  }
  if (!forceRefresh && authorizedBlobCache.has(mediaUrl)) {
    return authorizedBlobCache.get(mediaUrl)!;
  }
  if (!forceRefresh && authorizedInflight.has(mediaUrl)) {
    return authorizedInflight.get(mediaUrl)!;
  }

  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('Sign in required to load chat media.');
  }

  const promise = (async () => {
    const idToken = await user.getIdToken();
    const res = await fetch(resolveApiUrl(mediaUrl), {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) {
      throw new Error('You do not have permission to view this attachment.');
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const old = authorizedBlobCache.get(mediaUrl);
    if (old && old !== objectUrl) {
      URL.revokeObjectURL(old);
    }
    authorizedBlobCache.set(mediaUrl, objectUrl);
    return objectUrl;
  })().finally(() => {
    authorizedInflight.delete(mediaUrl);
  });

  authorizedInflight.set(mediaUrl, promise);
  return promise;
}

export async function downloadChatMedia(mediaUrl: string, fileName: string): Promise<void> {
  const objectUrl = await fetchAuthorizedChatMediaUrl(mediaUrl);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName || 'orbit-attachment';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function clearAuthorizedChatMediaCache(): void {
  for (const objUrl of authorizedBlobCache.values()) {
    URL.revokeObjectURL(objUrl);
  }
  authorizedBlobCache.clear();
  authorizedInflight.clear();
}

export async function deleteAuthorizedChatMedia(mediaUrl: string): Promise<void> {
  if (!mediaUrl || !mediaUrl.startsWith('/api/chat-media/')) return;

  const cached = authorizedBlobCache.get(mediaUrl);
  if (cached) {
    URL.revokeObjectURL(cached);
    authorizedBlobCache.delete(mediaUrl);
  }
  authorizedInflight.delete(mediaUrl);

  const user = auth.currentUser;
  if (!user || user.isAnonymous) return;
  try {
    const idToken = await user.getIdToken();
    await fetch(resolveApiUrl('/api/chat-media/expire'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ mediaUrl }),
    });
  } catch {
    // Non-fatal cleanup
  }
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

