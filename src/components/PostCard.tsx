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
import { formatRelativeTime, getOrbitShareUrl, VALIDATION_LIMITS } from '../lib/validation';
import type { Post, PostComment, UserPublic } from '../types/orbit';
import { OrbitAvatar } from './OrbitBrand';

interface PostCardProps {
  post: Post;
  currentUser: UserPublic;
  isBookmarked: boolean;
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
  onOpenProfile,
  onOpenCommunity,
  onSearchTag,
  onReportPost,
  onDeleted,
}: PostCardProps) {
  const isOwner = post.authorId === currentUser.uid;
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

  React.useEffect(() => {
    setLikesCount(post.likesCount);
    setCommentsCount(post.commentsCount);
  }, [post.likesCount, post.commentsCount]);

  React.useEffect(() => {
    setBookmarked(isBookmarked);
  }, [isBookmarked]);

  React.useEffect(() => {
    let active = true;
    void getDoc(doc(db, 'posts', post.id, 'likes', currentUser.uid))
      .then((snap) => {
        if (active) setLiked(snap.exists());
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [post.id, currentUser.uid]);

  const loadComments = async () => {
    setLoadingComments(true);
    try {
      const list = (await fetchPostComments(post.id)) as PostComment[];
      setComments(list);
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
            className="text-[#C44556] hover:underline font-medium"
          >
            {part}
          </button>
        );
      }
      if (part.startsWith('@') && part.length > 1) {
        return (
          <span key={idx} className="text-[#C44556] font-medium">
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

  return (
    <article className="bg-white border border-[#EDE1E3] rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)] transition-colors">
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
                className="font-display text-sm font-semibold text-[#1B1718] hover:text-[#C24253] truncate"
              >
                {post.authorName}
              </button>
              <span className="text-xs text-[#6E6265] truncate">@{post.authorUsername}</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#6E6265] mt-0.5 flex-wrap">
              <span>{formatRelativeTime(createdDate)}</span>
              {post.communityName && post.communityId && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onOpenCommunity?.(post.communityId)}
                    className="text-[#C44556] hover:underline font-medium"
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
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6]"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 mt-1 w-48 bg-white border border-[#EDE1E3] rounded-xl shadow-lg py-1.5 z-20">
              {isOwner ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(true);
                      setEditContent(post.content);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#1B1718] hover:bg-[#FDF5F6] flex items-center gap-2"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit post
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeletePost()}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2"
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
                      onReportPost(post);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#1B1718] hover:bg-[#FDF5F6] flex items-center gap-2"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report post
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void muteUser(currentUser.uid, post.authorId);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#1B1718] hover:bg-[#FDF5F6] flex items-center gap-2"
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    Mute @{post.authorUsername}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void blockUser(currentUser.uid, post.authorId);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2"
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
            className="w-full p-3 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-3 py-1.5 rounded-xl border border-[#EDE1E3] text-xs font-medium text-[#6E6265] hover:bg-[#FDF5F6]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingEdit}
              onClick={() => void handleSaveEdit()}
              className="px-3.5 py-1.5 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-xs font-medium"
            >
              {savingEdit ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      ) : (
        post.content && (
          <p className="mt-3 text-[15px] text-[#1B1718] leading-relaxed whitespace-pre-wrap break-words">
            {renderRichText(post.content)}
          </p>
        )
      )}

      {/* Media */}
      {post.mediaUrl && !mediaError && (
        <div className="mt-3.5 rounded-xl overflow-hidden border border-[#EDE1E3] bg-[#FDF5F6]">
          {post.mediaType === 'video' ? (
            <video src={post.mediaUrl} controls className="w-full max-h-[440px] bg-black" />
          ) : (
            <img
              src={post.mediaUrl}
              alt={post.content ? `Media from ${post.authorName}` : 'Post image'}
              referrerPolicy="no-referrer"
              onError={() => setMediaError(true)}
              className="w-full max-h-[520px] object-cover"
            />
          )}
        </div>
      )}

      {/* Actions */}
      <div className="mt-4 pt-3 border-t border-[#EDE1E3] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => void handleToggleLike()}
            aria-label={liked ? 'Unlike post' : 'Like post'}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
              liked
                ? 'text-[#C24253] bg-[#FCEAEA]'
                : 'text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6]'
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
                ? 'text-[#C24253] bg-[#FCEAEA]'
                : 'text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6]'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span className="tabular-nums">{commentsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleShare()}
            aria-label="Share post"
            className="min-h-[38px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6] transition-colors"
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
              ? 'text-[#C24253] bg-[#FCEAEA]'
              : 'text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6]'
          }`}
        >
          <Bookmark className="w-4 h-4" fill={bookmarked ? 'currentColor' : 'none'} />
        </button>
      </div>

      {/* Expandable Comments & Replies */}
      {showComments && (
        <div className="mt-4 pt-4 border-t border-[#EDE1E3] space-y-4">
          <form onSubmit={handleAddComment} className="space-y-2">
            {replyTarget && (
              <div className="flex items-center justify-between text-xs text-[#C24253] bg-[#FCEAEA]/70 px-3 py-1.5 rounded-xl">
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
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={replyTarget ? `Reply to @${replyTarget.authorUsername}...` : 'Write a comment...'}
                className="flex-1 px-3 py-2 rounded-xl border border-[#EDE1E3] bg-[#FDF5F6] text-xs text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none"
              />
              <button
                type="submit"
                disabled={submittingComment || !commentText.trim()}
                className="px-3.5 py-2 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-xs font-medium disabled:opacity-50"
              >
                {submittingComment ? '...' : 'Reply'}
              </button>
            </div>
          </form>

          {loadingComments ? (
            <p className="text-xs text-[#6E6265]">Loading comments...</p>
          ) : topLevelComments.length === 0 ? (
            <p className="text-xs text-[#6E6265]">No comments yet. Start the conversation.</p>
          ) : (
            <div className="space-y-3">
              {topLevelComments.map((comment) => {
                const replies = repliesByParent[comment.id] || [];
                const canDelete = comment.authorId === currentUser.uid || isOwner;
                return (
                  <div key={comment.id} className="space-y-2">
                    <div className="flex items-start gap-2.5">
                      <button type="button" onClick={() => onOpenProfile(comment.authorId)}>
                        <OrbitAvatar src={comment.authorAvatar} name={comment.authorName} size="xs" orbitRing={false} />
                      </button>
                      <div className="flex-1 min-w-0 bg-[#FDF5F6] rounded-xl px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs">
                            <button
                              type="button"
                              onClick={() => onOpenProfile(comment.authorId)}
                              className="font-semibold text-[#1B1718] hover:text-[#C24253]"
                            >
                              {comment.authorName}
                            </button>
                            <span className="text-[#6E6265]">
                              · {formatRelativeTime(comment.createdAt ? comment.createdAt.toDate() : null)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-[#6E6265]">
                            <button
                              type="button"
                              onClick={() => setReplyTarget(comment)}
                              className="hover:text-[#C24253] font-medium"
                            >
                              Reply
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteComment(comment.id)}
                                className="hover:text-red-600"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-[#1B1718] leading-relaxed">{comment.content}</p>
                      </div>
                    </div>

                    {replies.length > 0 && (
                      <div className="pl-8 space-y-2">
                        {replies.map((reply) => {
                          const canDeleteReply = reply.authorId === currentUser.uid || isOwner;
                          return (
                            <div key={reply.id} className="flex items-start gap-2">
                              <CornerDownRight className="w-3.5 h-3.5 text-[#6E6265] mt-2 shrink-0" />
                              <div className="flex-1 bg-[#FDF5F6] rounded-xl px-3 py-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 text-xs">
                                    <button
                                      type="button"
                                      onClick={() => onOpenProfile(reply.authorId)}
                                      className="font-semibold text-[#1B1718] hover:text-[#C24253]"
                                    >
                                      {reply.authorName}
                                    </button>
                                    <span className="text-[#6E6265]">
                                      · {formatRelativeTime(reply.createdAt ? reply.createdAt.toDate() : null)}
                                    </span>
                                  </div>
                                  {canDeleteReply && (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteComment(reply.id)}
                                      className="text-[11px] text-[#6E6265] hover:text-red-600"
                                    >
                                      Delete
                                    </button>
                                  )}
                                </div>
                                <p className="mt-1 text-xs text-[#1B1718] leading-relaxed">{reply.content}</p>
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
