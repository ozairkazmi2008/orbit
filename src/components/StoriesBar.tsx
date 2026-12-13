import React from 'react';
import { ChevronLeft, ChevronRight, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import { createStory, deleteStory } from '../lib/orbitApi';
import { uploadOrbitMedia } from '../lib/media';
import { formatRelativeTime, VALIDATION_LIMITS } from '../lib/validation';
import type { Story, UserPublic } from '../types/orbit';
import { OrbitAvatar } from './OrbitBrand';

interface StoriesBarProps {
  currentUser: UserPublic;
  stories: Story[];
  followingIds: Set<string>;
}

export function StoriesBar({ currentUser, stories, followingIds }: StoriesBarProps) {
  const [creating, setCreating] = React.useState(false);
  const [mediaUrl, setMediaUrl] = React.useState('');
  const [mediaType, setMediaType] = React.useState<'image' | 'video'>('image');
  const [caption, setCaption] = React.useState('');
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  const [viewingIndex, setViewingIndex] = React.useState<number | null>(null);

  // Only show active (non-expired) stories from current user or followed accounts
  const nowMs = Date.now();
  const visibleStories = stories.filter((s) => {
    const expMs = s.expiresAt ? s.expiresAt.toDate().getTime() : 0;
    if (expMs <= nowMs) return false;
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
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const res = await uploadOrbitMedia(file);
      setMediaUrl(res.url);
      setMediaType(res.mediaType);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Story upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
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

  return (
    <>
      <div className="bg-white border border-[#EDE1E3] rounded-2xl p-4 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
          {/* Add Story Button */}
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex flex-col items-center gap-1.5 shrink-0 group"
          >
            <div className="relative">
              <OrbitAvatar src={currentUser.avatarUrl} name={currentUser.displayName} size="md" orbitRing={false} />
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#D85465] text-white flex items-center justify-center ring-2 ring-white">
                <Plus className="w-3 h-3" />
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#1B1718] group-hover:text-[#C24253]">
              Add story
            </span>
          </button>

          {groupedByAuthor.length === 0 ? (
            <p className="text-xs text-[#6E6265] pl-2">
              Share a 24-hour Orbit Story or follow people to see theirs here.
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
                  <span className="text-[11px] font-medium text-[#1B1718] truncate w-full text-center group-hover:text-[#C24253]">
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
        <div className="fixed inset-0 z-50 bg-[#1B1718]/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#EDE1E3] rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#1B1718]">Add Orbit Story</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setCreating(false)}
                className="p-1.5 rounded-xl text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePublishStory} className="space-y-4">
              {mediaUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-[#EDE1E3] bg-[#FDF5F6] max-h-72">
                  {mediaType === 'video' ? (
                    <video src={mediaUrl} controls className="w-full max-h-72 bg-black" />
                  ) : (
                    <img
                      src={mediaUrl}
                      alt="Story preview"
                      referrerPolicy="no-referrer"
                      className="w-full max-h-72 object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setMediaUrl('')}
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center h-48 rounded-xl border border-dashed border-[#EDE1E3] bg-[#FDF5F6] hover:border-[#D85465] cursor-pointer transition-colors">
                  {uploading ? (
                    <Loader2 className="w-6 h-6 text-[#D85465] animate-spin" />
                  ) : (
                    <Upload className="w-6 h-6 text-[#D85465]" />
                  )}
                  <span className="mt-2 text-xs font-medium text-[#1B1718]">
                    {uploading ? 'Uploading...' : 'Upload photo or short video'}
                  </span>
                  <span className="mt-1 text-[11px] text-[#6E6265]">Expires automatically after 24 hours</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                    className="hidden"
                    onChange={handleFileSelect}
                  />
                </label>
              )}

              <div>
                <label htmlFor="story-caption" className="block text-xs font-medium text-[#1B1718] mb-1.5">
                  Caption (optional)
                </label>
                <input
                  id="story-caption"
                  type="text"
                  maxLength={VALIDATION_LIMITS.STORY_CAPTION_MAX}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a brief caption..."
                  className="w-full px-3.5 py-2 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none"
                />
              </div>

              {error && <p className="text-xs text-red-600">{error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="px-4 py-2 rounded-xl border border-[#EDE1E3] text-xs font-medium text-[#6E6265] hover:bg-[#FDF5F6]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading || !mediaUrl}
                  className="px-4 py-2 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-xs font-medium disabled:opacity-50"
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
          <div className="relative max-w-md w-full bg-[#1B1718] rounded-2xl overflow-hidden border border-white/10">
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
                {activeStory.authorId === currentUser.uid && (
                  <button
                    type="button"
                    aria-label="Delete story"
                    onClick={() => {
                      void deleteStory(activeStory.id);
                      setViewingIndex(null);
                    }}
                    className="p-2 rounded-lg text-white/80 hover:text-red-400 hover:bg-white/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close story"
                  onClick={() => setViewingIndex(null)}
                  className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Media */}
            <div className="aspect-[9/14] bg-black flex items-center justify-center">
              {activeStory.mediaType === 'video' ? (
                <video src={activeStory.mediaUrl} controls autoPlay className="w-full h-full object-contain" />
              ) : (
                <img
                  src={activeStory.mediaUrl}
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
