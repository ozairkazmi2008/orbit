import React from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { createPost } from '../lib/orbitApi';
import { VALIDATION_LIMITS } from '../lib/validation';
import type { Community, UserPublic } from '../types/orbit';
import { OrbitAvatar } from './OrbitBrand';

interface PostComposerProps {
  currentUser: UserPublic;
  community?: Community | null;
  placeholder?: string;
  isGuest?: boolean;
  onRequireAuth?: (action: string) => void;
  onPostCreated?: () => void;
}

export function PostComposer({
  currentUser,
  community = null,
  placeholder,
  isGuest = false,
  onRequireAuth,
  onPostCreated,
}: PostComposerProps) {
  const [content, setContent] = React.useState('');
  const [visibility, setVisibility] = React.useState<'public' | 'followers'>(
    currentUser.isPrivate ? 'followers' : 'public'
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth?.('publish a post');
      return;
    }
    setError('');
    if (!content.trim()) {
      setError('Write a thought, question, or message before posting.');
      return;
    }
    setSubmitting(true);
    try {
      await createPost({
        author: currentUser,
        content,
        mediaUrl: '',
        mediaType: 'none',
        community,
        visibility: community ? 'community' : visibility,
      });
      setContent('');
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
      className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-5"
    >
      <div className="flex items-start gap-3.5">
        <OrbitAvatar src={currentUser.avatarUrl} name={currentUser.displayName} size="md" />
        <div className="flex-1 min-w-0">
          <textarea
            rows={3}
            maxLength={VALIDATION_LIMITS.POST_CONTENT_MAX}
            value={content}
            onFocus={() => {
              if (isGuest) onRequireAuth?.('publish a post');
            }}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              isGuest
                ? 'Sign in or create an account to share thoughts and join public conversations...'
                : placeholder ||
                  (community
                    ? `Share a thought or question with ${community.name}...`
                    : "What's on your mind? Share a thought, feeling, opinion, or experience...")
            }
            className="w-full text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] bg-transparent border-0 focus:outline-none resize-none leading-relaxed"
          />

          {error && <p className="mt-2 text-xs text-red-400">{error}</p>}

          <div className="mt-3 pt-3 border-t border-[var(--border-color)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <MessageSquarePlus className="w-4 h-4 text-[var(--accent-soft)]" />
                <span>Use #hashtags or @mentions</span>
              </span>

              {!community && (
                <select
                  aria-label="Post visibility"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as 'public' | 'followers')}
                  className="ml-1 px-2.5 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)] text-xs font-medium text-[var(--text-primary)] focus:outline-none"
                >
                  <option value="public">Public</option>
                  <option value="followers">Followers only</option>
                </select>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                {content.length}/{VALIDATION_LIMITS.POST_CONTENT_MAX}
              </span>
              <button
                type="submit"
                disabled={submitting || (!isGuest && !content.trim())}
                className="px-4 py-2 rounded-xl orbit-gradient-btn text-white text-sm font-medium transition-all disabled:opacity-50 whitespace-nowrap"
              >
                {isGuest ? 'Sign in to Post' : submitting ? 'Publishing...' : 'Post'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
