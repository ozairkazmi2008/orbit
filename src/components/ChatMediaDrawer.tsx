import React from 'react';
import { Download, FileText, Film, Image as ImageIcon, X } from 'lucide-react';
import { downloadChatMedia } from '../lib/media';
import type { Message } from '../types/orbit';
import {
  AuthenticatedChatImage,
  AuthenticatedChatVideo,
  AuthenticatedDocumentCard,
} from './AuthenticatedChatMedia';

type MediaTab = 'photos' | 'videos' | 'documents';

export function ChatMediaDrawer({
  open,
  messages,
  onClose,
  onOpenImagePreview,
}: {
  open: boolean;
  messages: Message[];
  onClose: () => void;
  onOpenImagePreview: (resolvedUrl: string, mediaUrl: string, fileName: string) => void;
}) {
  const [tab, setTab] = React.useState<MediaTab>('photos');

  if (!open) return null;

  const photos = messages.filter(
    (m) => (m.messageType === 'image' || (m.messageType === 'gif' && m.mediaUrl)) && m.mediaUrl
  );
  const videos = messages.filter((m) => m.messageType === 'video' && m.mediaUrl);
  const documents = messages.filter((m) => m.messageType === 'document' && m.mediaUrl);

  return (
    <div className="absolute inset-0 z-20 sm:static sm:z-auto w-full sm:w-80 border-l border-white/[0.08] bg-[#13131A] flex flex-col min-h-0 shrink-0">
      <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
        <h2 className="font-display text-sm font-bold text-[#F8F8FA]">Media &amp; Files</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close media drawer"
          className="p-1 rounded-xl text-[#9A98A8] hover:text-[#F8F8FA] hover:bg-white/[0.06]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-2 border-b border-white/[0.08] grid grid-cols-3 gap-1 bg-[#181822]">
        <button
          type="button"
          onClick={() => setTab('photos')}
          className={`py-1.5 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors ${
            tab === 'photos'
              ? 'bg-[#F43F8E]/20 text-[#FF7EB6]'
              : 'text-[#9A98A8] hover:text-[#F8F8FA]'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>Photos ({photos.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('videos')}
          className={`py-1.5 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors ${
            tab === 'videos'
              ? 'bg-[#F43F8E]/20 text-[#FF7EB6]'
              : 'text-[#9A98A8] hover:text-[#F8F8FA]'
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          <span>Videos ({videos.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('documents')}
          className={`py-1.5 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors ${
            tab === 'documents'
              ? 'bg-[#F43F8E]/20 text-[#FF7EB6]'
              : 'text-[#9A98A8] hover:text-[#F8F8FA]'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Docs ({documents.length})</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {tab === 'photos' &&
          (photos.length === 0 ? (
            <p className="text-xs text-[#9A98A8] text-center py-8">
              No photos shared in this conversation yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {photos.map((m) => (
                <div
                  key={m.id}
                  className="relative group rounded-xl overflow-hidden border border-white/[0.08] aspect-square bg-[#181822]"
                >
                  <AuthenticatedChatImage
                    mediaUrl={m.mediaUrl!}
                    alt={m.mediaName || 'Shared photo'}
                    className="w-full h-full object-cover"
                    onOpenPreview={(resolvedUrl) =>
                      onOpenImagePreview(resolvedUrl, m.mediaUrl!, m.mediaName || 'photo.jpg')
                    }
                  />
                  <button
                    type="button"
                    aria-label="Download photo"
                    onClick={() => void downloadChatMedia(m.mediaUrl!, m.mediaName || 'photo.jpg')}
                    className="absolute bottom-1.5 right-1.5 p-1.5 rounded-lg bg-black/75 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ))}

        {tab === 'videos' &&
          (videos.length === 0 ? (
            <p className="text-xs text-[#9A98A8] text-center py-8">
              No videos shared in this conversation yet.
            </p>
          ) : (
            <div className="space-y-3">
              {videos.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-white/[0.08] p-2 bg-[#181822] space-y-1.5"
                >
                  <AuthenticatedChatVideo
                    mediaUrl={m.mediaUrl!}
                    className="w-full rounded-lg max-h-48 bg-black"
                  />
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-[11px] font-medium text-[#F8F8FA] truncate">
                      {m.mediaName || 'Video clip'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void downloadChatMedia(m.mediaUrl!, m.mediaName || 'video.mp4')}
                      className="text-[#FF7EB6] hover:text-[#F43F8E] p-1"
                      aria-label="Download video"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ))}

        {tab === 'documents' &&
          (documents.length === 0 ? (
            <p className="text-xs text-[#9A98A8] text-center py-8">
              No documents or files shared in this conversation yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {documents.map((m) => (
                <AuthenticatedDocumentCard
                  key={m.id}
                  mediaUrl={m.mediaUrl!}
                  fileName={m.mediaName || 'document'}
                  fileSize={m.mediaSize || 0}
                  mimeType={m.mediaMimeType || ''}
                />
              ))}
            </div>
          ))}
      </div>
    </div>
  );
}
