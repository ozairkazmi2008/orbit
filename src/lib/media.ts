import { auth } from './firebase';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm']);

const ALLOWED_CHAT_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_CHAT_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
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

const MAX_VIDEO_BYTES = 12 * 1024 * 1024;
const MAX_CHAT_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_CHAT_VIDEO_BYTES = 25 * 1024 * 1024;
const MAX_CHAT_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_CHAT_DOC_BYTES = 15 * 1024 * 1024;

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

async function compressImageIfNeeded(
  file: File,
  maxDim = 1600
): Promise<{ mimeType: string; dataBase64: string }> {
  if (file.type === 'image/gif' || file.size <= 900 * 1024) {
    const dataUrl = await fileToDataUrl(file);
    return { mimeType: file.type, dataBase64: dataUrl };
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not initialize image processor'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const dataBase64 = canvas.toDataURL(outputMime, 0.86);
      resolve({ mimeType: outputMime, dataBase64 });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid image file'));
    };
    img.src = objectUrl;
  });
}

export async function uploadOrbitMedia(
  file: File
): Promise<{ url: string; mediaType: 'image' | 'video' }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to upload media.');
  }

  const isImage = ALLOWED_IMAGE_TYPES.has(file.type);
  const isVideo = ALLOWED_VIDEO_TYPES.has(file.type);
  if (!isImage && !isVideo) {
    throw new Error('Supported formats: JPEG, PNG, WebP, GIF, MP4, and WebM.');
  }

  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    throw new Error('Videos must be 12 MB or smaller.');
  }

  const payload = isImage
    ? await compressImageIfNeeded(file)
    : { mimeType: file.type, dataBase64: await fileToDataUrl(file) };

  const idToken = await user.getIdToken();
  const res = await fetch('/api/media/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Media upload failed.');
  }

  return (await res.json()) as { url: string; mediaType: 'image' | 'video' };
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

  if (file.size <= 0) {
    throw new Error('Selected file is empty.');
  }

  if (ALLOWED_CHAT_IMAGE_TYPES.has(baseMime)) {
    if (file.size > MAX_CHAT_IMAGE_BYTES) {
      throw new Error('Images and GIFs must be 10 MB or smaller.');
    }
    return { category: 'image', mimeType: baseMime, fileName };
  }

  if (ALLOWED_CHAT_VIDEO_TYPES.has(baseMime)) {
    if (file.size > MAX_CHAT_VIDEO_BYTES) {
      throw new Error('Videos must be 25 MB or smaller.');
    }
    return { category: 'video', mimeType: baseMime, fileName };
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
    'Unsupported file type. Send images, GIFs, videos (MP4/WebM/MOV), voice audio, PDF, Word, Excel, PowerPoint, TXT, CSV, or ZIP.'
  );
}

export async function uploadOrbitChatMedia(params: {
  file: Blob & { name?: string };
  conversationId: string;
  explicitCategory?: ChatUploadCategory;
  onProgress?: (percent: number) => void;
}): Promise<ChatUploadResult> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to upload files.');
  }

  const validated = validateChatUploadFile(params.file, params.explicitCategory);
  const idToken = await user.getIdToken();

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/chat-media/upload');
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
  if (!user) {
    throw new Error('Please sign in to forward media.');
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/chat-media/copy', {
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
  if (!user) {
    throw new Error('Sign in required to load chat media.');
  }

  const promise = (async () => {
    const idToken = await user.getIdToken();
    const res = await fetch(mediaUrl, {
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
  if (!user) return;
  try {
    const idToken = await user.getIdToken();
    await fetch('/api/chat-media/expire', {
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
