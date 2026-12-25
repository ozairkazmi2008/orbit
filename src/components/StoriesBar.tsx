import React from 'react';
import { ChevronLeft, ChevronRight, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import { createStory, deleteStory } from '../lib/orbitApi';
import { uploadOrbitMedia } from '../lib/media';
import { formatRelativeTime, resolveMediaUrl, VALIDATION_LIMITS } from '../lib/validation';
import type { Story, UserPublic } from '../types/orbit';
import { OrbitAvatar } from './OrbitBrand';

interface StoriesBarProps {
  currentUser: UserPublic;
  stories: Story[];
  followingIds: Set<string>;
  isGuest?: boolean;
  onRequireAuth?: (action: string) => void;
}

export function StoriesBar({
  currentUser,
  stories,
  followingIds,
  isGuest = false,
  onRequireAuth,
}: StoriesBarProps) {
  const [creating, setCreating] = React.useState(false);
  const [mediaUrl, setMediaUrl] = React.useState('');
  const [mediaType, setMediaType] = React.useState<'image' | 'video'>('image');
  const [caption, setCaption] = React.useState('');
  const [uploading, setUploading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState<number | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  const [viewingIndex, setViewingIndex] = React.useState<number | null>(null);

  // Show active (non-expired) stories; guests see all active stories while signed-in users see own + following (or public if none followed)
  const nowMs = Date.now();
  const visibleStories = stories.filter((s) => {
    const expMs = s.expiresAt ? s.expiresAt.toDate().getTime() : 0;
    if (expMs <= nowMs) return false;
    if (isGuest) return true;
    return s.authorId === currentUser.uid || followingIds.has(s.authorId);
  });

  // Group by author so each user has a clean ring
  const groupedByAuthor = React.useMemo(() => {
    const map = new Map<string, Story[]>();
    for (const s of visibleStories) {
      const arr = map.get(s.authorId) || [];
      arr.push(s);
      map.set(s.authorId, arr);
    }
    return Array.from(map.entries()).map(([authorId, items]) => ({
      authorId,
      authorName: items[0].authorName,
      authorUsername: items[0].authorUsername,
      authorAvatar: items[0].authorAvatar,
      items,
    }));
  }, [visibleStories]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (isGuest) {
      onRequireAuth?.('share an Orbit Story');
      return;
    }
    setError('');
    setUploading(true);
    setUploadProgress(5);
    try {
      const res = await uploadOrbitMedia(file, {
        onProgress: (pct) => setUploadProgress(pct),
      });
      setMediaUrl(res.url);
      setMediaType(res.mediaType);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Story upload failed.');
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth?.('share an Orbit Story');
      return;
    }
    if (!mediaUrl) {
      setError('Upload an image or short video first.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await createStory({
        author: currentUser,
        mediaUrl,
        mediaType,
        caption,
      });
      setCreating(false);
      setMediaUrl('');
      setCaption('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish story.');
    } finally {
      setSaving(false);
    }
  };

  const activeStory = viewingIndex !== null ? visibleStories[viewingIndex] || null : null;
  const resolvedModalMediaUrl = resolveMediaUrl(mediaUrl);

  return (
    <>
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4">
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
          {/* Add Story Button */}
          <button
            type="button"
            onClick={() => {
              if (isGuest) {
                onRequireAuth?.('share an Orbit Story');
                return;
              }
              setCreating(true);
            }}
            className="flex flex-col items-center gap-1.5 shrink-0 group"
          >
            <div className="relative">
              <OrbitAvatar src={currentUser.avatarUrl} name={currentUser.displayName} size="md" orbitRing={false} />
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full orbit-gradient-btn text-white flex items-center justify-center ring-2 ring-[var(--bg-card)]">
                <Plus className="w-3 h-3" />
              </span>
            </div>
            <span className="text-[11px] font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-soft)]">
              Add story
            </span>
          </button>

          {groupedByAuthor.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] pl-2">
              {isGuest
                ? 'Active 24-hour Orbit Stories from the community will appear here.'
                : 'Share a 24-hour Orbit Story or follow people to see theirs here.'}
            </p>
          ) : (
            groupedByAuthor.map((group) => {
              const firstIndex = visibleStories.findIndex((s) => s.authorId === group.authorId);
              return (
                <button
                  key={group.authorId}
                  type="button"
                  onClick={() => setViewingIndex(firstIndex)}
                  className="flex flex-col items-center gap-1.5 shrink-0 group max-w-[72px]"
                >
                  <OrbitAvatar
                    src={group.authorAvatar}
                    name={group.authorName}
                    size="md"
                    hasStoryRing
                  />
                  <span className="text-[11px] font-medium text-[var(--text-primary)] truncate w-full text-center group-hover:text-[var(--accent-soft)]">
                    {group.authorId === currentUser.uid ? 'Your story' : group.authorName.split(' ')[0]}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Create Story Modal */}
      {creating && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Add Orbit Story</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setCreating(false)}
                className="p-1.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-background)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePublishStory} className="space-y-4">
              {resolvedModalMediaUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-[var(--border-color)] bg-[var(--input-background)] max-h-72">
                  {mediaType === 'video' ? (
                    <video src={resolvedModalMediaUrl} controls playsInline preload="metadata" className="w-full max-h-72 bg-black" />
                  ) : (
                    <img
                      src={resolvedModalMediaUrl}
                      alt="Story preview"
                      referrerPolicy="no-referrer"
                      className="w-full max-h-72 object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setMediaUrl('')}
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/75 text-white flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center h-48 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--input-background)] hover:border-[var(--accent-primary)] cursor-pointer transition-colors">
                  {uploading ? (
                    <Loader2 className="w-6 h-6 text-[var(--accent-soft)] animate-spin" />
                  ) : (
                    <Upload className="w-6 h-6 text-[var(--accent-soft)]" />
                  )}
                  <span className="mt-2 text-xs font-medium text-[var(--text-primary)]">
                    {uploading
                      ? `Uploading${uploadProgress !== null ? ` (${uploadProgress}%)` : '...'}`
                      : 'Upload photo or short video'}
                  </span>
                  <span className="mt-1 text-[11px] text-[var(--text-secondary)]">Expires automatically after 24 hours</span>
                  <input
                    type="file"
                    accept="image/*,video/mp4,video/webm,video/quicktime,video/x-m4v,video/3gpp,.jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.mov,.m4v,.3gp"
                    className="hidden"
                    onChange={handleFileSelect}
                  />
                </label>
              )}

              <div>
                <label htmlFor="story-caption" className="block text-xs font-medium text-[var(--text-body)] mb-1.5">
                  Caption (optional)
                </label>
                <input
                  id="story-caption"
                  type="text"
                  maxLength={VALIDATION_LIMITS.STORY_CAPTION_MAX}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a brief caption..."
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-card-elevated)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              {error && <p className="text-xs text-red-400">{error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)] text-xs font-medium text-[var(--text-body)] hover:bg-[var(--hover-background)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading || !mediaUrl}
                  className="px-4 py-2 rounded-xl orbit-gradient-btn text-white text-xs font-medium disabled:opacity-50"
                >
                  {saving ? 'Sharing...' : 'Share story'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Story Viewer Modal */}
      {activeStory && viewingIndex !== null && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div className="relative max-w-md w-full bg-[var(--bg-card)] rounded-2xl overflow-hidden border border-[var(--border-color)]">
            {/* Top Bar */}
            <div className="absolute top-0 left-0 right-0 z-20 p-4 bg-gradient-to-b from-black/75 to-transparent flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <OrbitAvatar src={activeStory.authorAvatar} name={activeStory.authorName} size="sm" orbitRing={false} />
                <div>
                  <p className="text-xs font-semibold text-white">{activeStory.authorName}</p>
                  <p className="text-[11px] text-white/75">
                    @{activeStory.authorUsername} · {formatRelativeTime(activeStory.createdAt ? activeStory.createdAt.toDate() : null)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!isGuest && activeStory.authorId === currentUser.uid && (
                  <button
                    type="button"
                    aria-label="Delete story"
                    onClick={() => {
                      void deleteStory(activeStory.id);
                      setViewingIndex(null);
                    }}
                    className="p-2 rounded-lg text-white/80 hover:text-red-400 hover:bg-[var(--hover-background)]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close story"
                  onClick={() => setViewingIndex(null)}
                  className="p-2 rounded-lg text-white/80 hover:text-[var(--text-primary)] hover:bg-[var(--hover-background)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Media */}
            <div className="aspect-[9/14] bg-black flex items-center justify-center">
              {activeStory.mediaType === 'video' ? (
                <video
                  src={resolveMediaUrl(activeStory.mediaUrl)}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={resolveMediaUrl(activeStory.mediaUrl)}
                  alt={activeStory.caption || 'Orbit Story'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            {activeStory.caption && (
              <div className="absolute bottom-0 left-0 right-0 p-5 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
                <p className="text-sm text-white leading-relaxed">{activeStory.caption}</p>
              </div>
            )}

            {/* Navigation */}
            {viewingIndex > 0 && (
              <button
                type="button"
                aria-label="Previous story"
                onClick={() => setViewingIndex(viewingIndex - 1)}
                className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/80"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            {viewingIndex < visibleStories.length - 1 && (
              <button
                type="button"
                aria-label="Next story"
                onClick={() => setViewingIndex(viewingIndex + 1)}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/80"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
