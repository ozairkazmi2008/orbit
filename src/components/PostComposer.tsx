import React from 'react';
import { Image as ImageIcon, Loader2, Video, X } from 'lucide-react';
import { createPost } from '../lib/orbitApi';
import { uploadOrbitMedia } from '../lib/media';
import { VALIDATION_LIMITS } from '../lib/validation';
import type { Community, UserPublic } from '../types/orbit';
import { OrbitAvatar } from './OrbitBrand';

interface PostComposerProps {
  currentUser: UserPublic;
  community?: Community | null;
  placeholder?: string;
  onPostCreated?: () => void;
}

export function PostComposer({
  currentUser,
  community = null,
  placeholder,
  onPostCreated,
}: PostComposerProps) {
  const [content, setContent] = React.useState('');
  const [mediaUrl, setMediaUrl] = React.useState('');
  const [mediaType, setMediaType] = React.useState<'none' | 'image' | 'video'>('none');
  const [visibility, setVisibility] = React.useState<'public' | 'followers'>(
    currentUser.isPrivate ? 'followers' : 'public'
  );
  const [uploading, setUploading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, acceptType: 'image' | 'video') => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const res = await uploadOrbitMedia(file);
      if (res.mediaType !== acceptType) {
        throw new Error(`Please select a valid ${acceptType} file.`);
      }
      setMediaUrl(res.url);
      setMediaType(res.mediaType);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!content.trim() && !mediaUrl) {
      setError('Write something or attach an image or video.');
      return;
    }
    setSubmitting(true);
    try {
      await createPost({
        author: currentUser,
        content,
        mediaUrl,
        mediaType,
        community,
        visibility: community ? 'community' : visibility,
      });
      setContent('');
      setMediaUrl('');
      setMediaType('none');
      onPostCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish post.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-[#EDE1E3] rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]"
    >
      <div className="flex items-start gap-3.5">
        <OrbitAvatar src={currentUser.avatarUrl} name={currentUser.displayName} size="md" />
        <div className="flex-1 min-w-0">
          <textarea
            rows={3}
            maxLength={VALIDATION_LIMITS.POST_CONTENT_MAX}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              placeholder ||
              (community
                ? `Share an update with ${community.name}...`
                : 'Share a thought, photo, or moment with your Orbit...')
            }
            className="w-full text-[15px] text-[#1B1718] placeholder:text-[#6E6265]/70 bg-transparent border-0 focus:outline-none resize-none leading-relaxed"
          />

          {mediaUrl && (
            <div className="relative mt-3 rounded-xl overflow-hidden border border-[#EDE1E3] bg-[#FDF5F6]">
              <button
                type="button"
                aria-label="Remove attachment"
                onClick={() => {
                  setMediaUrl('');
                  setMediaType('none');
                }}
                className="absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-full bg-[#1B1718]/75 text-white flex items-center justify-center hover:bg-[#1B1718]"
              >
                <X className="w-4 h-4" />
              </button>
              {mediaType === 'video' ? (
                <video src={mediaUrl} controls className="w-full max-h-80 object-contain bg-black" />
              ) : (
                <img
                  src={mediaUrl}
                  alt="Post attachment preview"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-80 object-cover"
                />
              )}
            </div>
          )}

          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

          <div className="mt-3 pt-3 border-t border-[#EDE1E3] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              <label className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium text-[#6E6265] hover:text-[#C24253] hover:bg-[#FCEAEA]/70 inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                <ImageIcon className="w-4 h-4" />
                <span>Photo</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e, 'image')}
                />
              </label>

              <label className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium text-[#6E6265] hover:text-[#C24253] hover:bg-[#FCEAEA]/70 inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                <Video className="w-4 h-4" />
                <span>Video</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e, 'video')}
                />
              </label>

              {!community && (
                <select
                  aria-label="Post visibility"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as 'public' | 'followers')}
                  className="ml-1 px-2.5 py-1.5 rounded-xl border border-[#EDE1E3] bg-[#FDF5F6] text-xs font-medium text-[#1B1718] focus:outline-none"
                >
                  <option value="public">Public</option>
                  <option value="followers">Followers only</option>
                </select>
              )}
            </div>

            <div className="flex items-center gap-3">
              {uploading && (
                <span className="text-xs text-[#6E6265] inline-flex items-center gap-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Uploading...
                </span>
              )}
              <span className="text-[11px] text-[#6E6265] tabular-nums">
                {content.length}/{VALIDATION_LIMITS.POST_CONTENT_MAX}
              </span>
              <button
                type="submit"
                disabled={submitting || uploading || (!content.trim() && !mediaUrl)}
                className="px-4 py-2 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {submitting ? 'Publishing...' : 'Post'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
