import React from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  Bookmark,
  CornerDownRight,
  Edit3,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Share2,
  ShieldBan,
  Trash2,
  VolumeX,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import { db } from '../lib/firebase';
import {
  addComment,
  blockUser,
  deleteComment,
  deletePost,
  editPost,
  fetchPostComments,
  muteUser,
  toggleBookmark,
  toggleLikePost,
} from '../lib/orbitApi';
import { formatRelativeTime, getOrbitShareUrl, resolveMediaUrl, VALIDATION_LIMITS } from '../lib/validation';
import type { Post, PostComment, UserPublic } from '../types/orbit';
import { OrbitAvatar } from './OrbitBrand';

interface PostCardProps {
  post: Post;
  currentUser: UserPublic;
  isBookmarked: boolean;
  isGuest?: boolean;
  onRequireAuth?: (action: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenCommunity?: (communityId: string) => void;
  onSearchTag?: (tag: string) => void;
  onReportPost: (post: Post) => void;
  onDeleted?: (postId: string) => void;
}

export function PostCard({
  post,
  currentUser,
  isBookmarked,
  isGuest = false,
  onRequireAuth,
  onOpenProfile,
  onOpenCommunity,
  onSearchTag,
  onReportPost,
  onDeleted,
}: PostCardProps) {
  const isOwner = !isGuest && post.authorId === currentUser.uid;
  const [liked, setLiked] = React.useState(false);
  const [likesCount, setLikesCount] = React.useState(post.likesCount);
  const [commentsCount, setCommentsCount] = React.useState(post.commentsCount);
  const [bookmarked, setBookmarked] = React.useState(isBookmarked);
  const [showComments, setShowComments] = React.useState(false);
  const [comments, setComments] = React.useState<PostComment[]>([]);
  const [loadingComments, setLoadingComments] = React.useState(false);
  const [commentText, setCommentText] = React.useState('');
  const [replyTarget, setReplyTarget] = React.useState<PostComment | null>(null);
  const [submittingComment, setSubmittingComment] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [isEditing, setIsEditing] = React.useState(false);
  const [editContent, setEditContent] = React.useState(post.content);
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [shareCopied, setShareCopied] = React.useState(false);
  const [mediaError, setMediaError] = React.useState(false);
  const [mediaRetryNonce, setMediaRetryNonce] = React.useState(0);

  React.useEffect(() => {
    setLikesCount(post.likesCount);
    setCommentsCount(post.commentsCount);
  }, [post.likesCount, post.commentsCount]);

  React.useEffect(() => {
    setMediaError(false);
  }, [post.mediaUrl]);

  React.useEffect(() => {
    setBookmarked(isBookmarked);
  }, [isBookmarked]);

  React.useEffect(() => {
    if (isGuest) {
      setLiked(false);
      return;
    }
    let active = true;
    void getDoc(doc(db, 'posts', post.id, 'likes', currentUser.uid))
      .then((snap) => {
        if (active) setLiked(snap.exists());
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [post.id, currentUser.uid, isGuest]);

  const loadComments = async () => {
    setLoadingComments(true);
    try {
      const list = (await fetchPostComments(post.id)) as PostComment[];
      setComments(list);
    } catch {
      setComments([]);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleToggleComments = () => {
    const next = !showComments;
    setShowComments(next);
    if (next && comments.length === 0) {
      void loadComments();
    }
  };

  const handleToggleLike = async () => {
    if (isGuest) {
      onRequireAuth?.('like posts');
      return;
    }
    const prevLiked = liked;
    setLiked(!prevLiked);
    setLikesCount((c) => Math.max(0, c + (prevLiked ? -1 : 1)));
    try {
      await toggleLikePost(post, currentUser, prevLiked);
    } catch {
      setLiked(prevLiked);
      setLikesCount((c) => Math.max(0, c + (prevLiked ? 1 : -1)));
    }
  };

  const handleToggleBookmark = async () => {
    if (isGuest) {
      onRequireAuth?.('bookmark posts');
      return;
    }
    const prev = bookmarked;
    setBookmarked(!prev);
    try {
      await toggleBookmark(currentUser.uid, post.id, prev);
    } catch {
      setBookmarked(prev);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth?.('comment on posts');
      return;
    }
    if (!commentText.trim()) return;
    setSubmittingComment(true);
    try {
      await addComment({
        post,
        actor: currentUser,
        content: commentText,
        parentCommentId: replyTarget?.id || '',
        replyToAuthorId: replyTarget?.authorId || '',
      });
      setCommentText('');
      setReplyTarget(null);
      setCommentsCount((c) => c + 1);
      await loadComments();
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    await deleteComment(post.id, commentId);
    setComments((prev) => prev.filter((c) => c.id !== commentId));
    setCommentsCount((c) => Math.max(0, c - 1));
  };

  const handleSaveEdit = async () => {
    setSavingEdit(true);
    try {
      await editPost(post.id, {
        content: editContent,
        mediaUrl: post.mediaUrl,
        mediaType: post.mediaType,
      });
      setIsEditing(false);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePost = async () => {
    setMenuOpen(false);
    await deletePost(post);
    onDeleted?.(post.id);
  };

  const handleShare = async () => {
    const shareUrl = getOrbitShareUrl(`/?post=${post.id}`);
    try {
      await navigator.clipboard.writeText(shareUrl);
      trackEvent('share', { content_type: 'post' });
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1800);
    } catch {
      setShareCopied(false);
    }
  };

  const renderRichText = (text: string) => {
    const parts = text.split(/(#[a-zA-Z0-9_]+|@[a-z0-9_]+)/gi);
    return parts.map((part, idx) => {
      if (part.startsWith('#') && part.length > 1) {
        const tag = part.slice(1).toLowerCase();
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onSearchTag?.(tag)}
            className="text-[#FF7EB6] hover:underline font-medium"
          >
            {part}
          </button>
        );
      }
      if (part.startsWith('@') && part.length > 1) {
        return (
          <span key={idx} className="text-[#FF7EB6] font-medium">
            {part}
          </span>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const topLevelComments = comments.filter((c) => !c.parentCommentId);
  const repliesByParent = comments.reduce<Record<string, PostComment[]>>((acc, c) => {
    if (c.parentCommentId) {
      acc[c.parentCommentId] = acc[c.parentCommentId] || [];
      acc[c.parentCommentId].push(c);
    }
    return acc;
  }, {});

  const createdDate = post.createdAt ? post.createdAt.toDate() : null;
  const resolvedPostMediaUrl = resolveMediaUrl(post.mediaUrl);

  return (
    <article className="bg-[#13131A] border border-white/[0.08] rounded-2xl p-4 sm:p-5 transition-colors">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onOpenProfile(post.authorId)}
            className="shrink-0 rounded-full"
          >
            <OrbitAvatar src={post.authorAvatar} name={post.authorName} size="md" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => onOpenProfile(post.authorId)}
                className="font-display text-sm font-semibold text-[#F8F8FA] hover:text-[#FF7EB6] truncate"
              >
                {post.authorName}
              </button>
              <span className="text-xs text-[#9A98A8] truncate">@{post.authorUsername}</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#9A98A8] mt-0.5 flex-wrap">
              <span>{formatRelativeTime(createdDate)}</span>
              {post.communityName && post.communityId && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onOpenCommunity?.(post.communityId)}
                    className="text-[#FF7EB6] hover:underline font-medium"
                  >
                    {post.communityName}
                  </button>
                </>
              )}
              {post.visibility === 'followers' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Followers only</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Context Menu */}
        <div className="relative shrink-0">
          <button
            type="button"
            aria-label="Post options"
            onClick={() => setMenuOpen((o) => !o)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[#9A98A8] hover:text-white hover:bg-[#1E1E2A]"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 mt-1 w-48 bg-[#181822] border border-white/[0.1] rounded-xl shadow-2xl py-1.5 z-20">
              {isOwner ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(true);
                      setEditContent(post.content);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#F8F8FA] hover:bg-[#222230] flex items-center gap-2"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit post
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeletePost()}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-400 hover:bg-red-500/15 flex items-center gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete post
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (isGuest) {
                        onRequireAuth?.('report posts');
                        return;
                      }
                      onReportPost(post);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#F8F8FA] hover:bg-[#222230] flex items-center gap-2"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report post
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (isGuest) {
                        onRequireAuth?.('mute accounts');
                        return;
                      }
                      void muteUser(currentUser.uid, post.authorId);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#F8F8FA] hover:bg-[#222230] flex items-center gap-2"
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    Mute @{post.authorUsername}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (isGuest) {
                        onRequireAuth?.('block accounts');
                        return;
                      }
                      void blockUser(currentUser.uid, post.authorId);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-400 hover:bg-red-500/15 flex items-center gap-2"
                  >
                    <ShieldBan className="w-3.5 h-3.5" />
                    Block @{post.authorUsername}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      {isEditing ? (
        <div className="mt-3 space-y-2.5">
          <textarea
            rows={3}
            maxLength={VALIDATION_LIMITS.POST_CONTENT_MAX}
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            className="w-full p-3 rounded-xl border border-white/[0.08] bg-[#16161F] text-sm text-[#F8F8FA] focus:bg-[#1B1B26] focus:border-[#F43F8E] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-3 py-1.5 rounded-xl border border-white/[0.08] text-xs font-medium text-[#9A98A8] hover:bg-[#1E1E2A] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingEdit}
              onClick={() => void handleSaveEdit()}
              className="px-3.5 py-1.5 rounded-xl orbit-gradient-btn text-white text-xs font-medium"
            >
              {savingEdit ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      ) : (
        post.content && (
          <p className="mt-3 text-[15px] text-[#F1EFF6] leading-relaxed whitespace-pre-wrap break-words">
            {renderRichText(post.content)}
          </p>
        )
      )}

      {/* Media */}
      {resolvedPostMediaUrl && (
        mediaError ? (
          <div className="mt-3.5 rounded-xl border border-white/[0.08] bg-[#16161F] px-4 py-5 flex items-center justify-between gap-3">
            <span className="text-xs text-[#9A98A8]">
              Unable to load attached {post.mediaType === 'video' ? 'video' : 'image'}.
            </span>
            <button
              type="button"
              onClick={() => {
                setMediaError(false);
                setMediaRetryNonce((n) => n + 1);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#1E1E2A] border border-white/[0.08] text-xs font-medium text-[#FF7EB6] hover:bg-[#262636]"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="mt-3.5 rounded-xl overflow-hidden border border-white/[0.08] bg-[#16161F]">
            {post.mediaType === 'video' ? (
              <video
                key={`vid-${mediaRetryNonce}`}
                src={resolvedPostMediaUrl}
                controls
                playsInline
                preload="metadata"
                onError={() => setMediaError(true)}
                className="w-full max-h-[440px] bg-black"
              />
            ) : (
              <img
                key={`img-${mediaRetryNonce}`}
                src={resolvedPostMediaUrl}
                alt={post.content ? `Media from ${post.authorName}` : 'Post image'}
                referrerPolicy="no-referrer"
                onError={() => setMediaError(true)}
                className="w-full max-h-[520px] object-cover"
              />
            )}
          </div>
        )
      )}

      {/* Actions */}
      <div className="mt-4 pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => void handleToggleLike()}
            aria-label={liked ? 'Unlike post' : 'Like post'}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
              liked
                ? 'text-[#FF7EB6] bg-[#F43F8E]/15'
                : 'text-[#9A98A8] hover:text-white hover:bg-[#1E1E2A]'
            }`}
          >
            <Heart className="w-4 h-4" fill={liked ? 'currentColor' : 'none'} />
            <span className="tabular-nums">{likesCount}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleComments}
            aria-label="Toggle comments"
            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
              showComments
                ? 'text-[#FF7EB6] bg-[#F43F8E]/15'
                : 'text-[#9A98A8] hover:text-white hover:bg-[#1E1E2A]'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span className="tabular-nums">{commentsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleShare()}
            aria-label="Share post"
            className="min-h-[38px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium text-[#9A98A8] hover:text-white hover:bg-[#1E1E2A] transition-colors"
          >
            <Share2 className="w-4 h-4" />
            <span>{shareCopied ? 'Copied' : 'Share'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleToggleBookmark()}
          aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark post'}
          className={`min-h-[38px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
            bookmarked
              ? 'text-[#FF7EB6] bg-[#F43F8E]/15'
              : 'text-[#9A98A8] hover:text-white hover:bg-[#1E1E2A]'
          }`}
        >
          <Bookmark className="w-4 h-4" fill={bookmarked ? 'currentColor' : 'none'} />
        </button>
      </div>

      {/* Expandable Comments & Replies */}
      {showComments && (
        <div className="mt-4 pt-4 border-t border-white/[0.08] space-y-4">
          <form onSubmit={handleAddComment} className="space-y-2">
            {replyTarget && (
              <div className="flex items-center justify-between text-xs text-[#FF7EB6] bg-[#F43F8E]/15 px-3 py-1.5 rounded-xl">
                <span>Replying to @{replyTarget.authorUsername}</span>
                <button type="button" onClick={() => setReplyTarget(null)} className="underline">
                  Cancel
                </button>
              </div>
            )}
            <div className="flex items-center gap-2.5">
              <OrbitAvatar src={currentUser.avatarUrl} name={currentUser.displayName} size="xs" orbitRing={false} />
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.COMMENT_CONTENT_MAX}
                value={commentText}
                onFocus={() => {
                  if (isGuest) onRequireAuth?.('comment on posts');
                }}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={
                  isGuest
                    ? 'Sign in to write a comment...'
                    : replyTarget
                      ? `Reply to @${replyTarget.authorUsername}...`
                      : 'Write a comment...'
                }
                className="flex-1 px-3 py-2 rounded-xl border border-white/[0.08] bg-[#16161F] text-xs text-[#F8F8FA] placeholder:text-[#7D7B8E] focus:bg-[#1B1B26] focus:border-[#F43F8E] focus:outline-none"
              />
              <button
                type="submit"
                disabled={submittingComment || (!isGuest && !commentText.trim())}
                className="px-3.5 py-2 rounded-xl orbit-gradient-btn text-white text-xs font-medium disabled:opacity-50"
              >
                {submittingComment ? '...' : isGuest ? 'Sign in' : 'Reply'}
              </button>
            </div>
          </form>

          {loadingComments ? (
            <p className="text-xs text-[#9A98A8]">Loading comments...</p>
          ) : topLevelComments.length === 0 ? (
            <p className="text-xs text-[#9A98A8]">No comments yet. Start the conversation.</p>
          ) : (
            <div className="space-y-3">
              {topLevelComments.map((comment) => {
                const replies = repliesByParent[comment.id] || [];
                const canDelete = !isGuest && (comment.authorId === currentUser.uid || isOwner);
                return (
                  <div key={comment.id} className="space-y-2">
                    <div className="flex items-start gap-2.5">
                      <button type="button" onClick={() => onOpenProfile(comment.authorId)}>
                        <OrbitAvatar src={comment.authorAvatar} name={comment.authorName} size="xs" orbitRing={false} />
                      </button>
                      <div className="flex-1 min-w-0 bg-[#181822] border border-white/[0.06] rounded-xl px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs">
                            <button
                              type="button"
                              onClick={() => onOpenProfile(comment.authorId)}
                              className="font-semibold text-[#F8F8FA] hover:text-[#FF7EB6]"
                            >
                              {comment.authorName}
                            </button>
                            <span className="text-[#9A98A8]">
                              · {formatRelativeTime(comment.createdAt ? comment.createdAt.toDate() : null)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-[#9A98A8]">
                            <button
                              type="button"
                              onClick={() => {
                                if (isGuest) {
                                  onRequireAuth?.('reply to comments');
                                  return;
                                }
                                setReplyTarget(comment);
                              }}
                              className="hover:text-[#FF7EB6] font-medium"
                            >
                              Reply
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteComment(comment.id)}
                                className="hover:text-red-400"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-[#E5E4EE] leading-relaxed">{comment.content}</p>
                      </div>
                    </div>

                    {replies.length > 0 && (
                      <div className="pl-8 space-y-2">
                        {replies.map((reply) => {
                          const canDeleteReply = reply.authorId === currentUser.uid || isOwner;
                          return (
                            <div key={reply.id} className="flex items-start gap-2">
                              <CornerDownRight className="w-3.5 h-3.5 text-[#7D7B8E] mt-2 shrink-0" />
                              <div className="flex-1 bg-[#181822] border border-white/[0.06] rounded-xl px-3 py-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 text-xs">
                                    <button
                                      type="button"
                                      onClick={() => onOpenProfile(reply.authorId)}
                                      className="font-semibold text-[#F8F8FA] hover:text-[#FF7EB6]"
                                    >
                                      {reply.authorName}
                                    </button>
                                    <span className="text-[#9A98A8]">
                                      · {formatRelativeTime(reply.createdAt ? reply.createdAt.toDate() : null)}
                                    </span>
                                  </div>
                                  {canDeleteReply && (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteComment(reply.id)}
                                      className="text-[11px] text-[#9A98A8] hover:text-red-400"
                                    >
                                      Delete
                                    </button>
                                  )}
                                </div>
                                <p className="mt-1 text-xs text-[#E5E4EE] leading-relaxed">{reply.content}</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
