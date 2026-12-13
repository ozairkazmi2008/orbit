import React from 'react';
import {
  Calendar,
  Edit3,
  Flag,
  Globe,
  Lock,
  Mail,
  MapPin,
  Share2,
  ShieldBan,
  UserCheck,
  UserPlus,
  VolumeX,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import {
  blockUser,
  fetchUserFollowersAndFollowing,
  followUser,
  getOrCreateConversation,
  muteUser,
  unblockUser,
  unfollowUser,
  unmuteUser,
} from '../lib/orbitApi';
import { formatReadableError, getOrbitShareUrl } from '../lib/validation';
import type {
  Community,
  Conversation,
  Post,
  UserPrivateInfo,
  UserPublic,
} from '../types/orbit';
import { EmptyState, OrbitAvatar } from './OrbitBrand';
import { MyOrbitView } from './MyOrbitView';
import { PostCard } from './PostCard';

interface ProfileViewProps {
  profileUser: UserPublic;
  currentUser: UserPublic;
  currentUserPrivate: UserPrivateInfo | null;
  posts: Post[];
  communities: Community[];
  joinedCommunityIds: Set<string>;
  followingIds: Set<string>;
  bookmarkedPostIds: Set<string>;
  blockedUserIds: Set<string>;
  mutedUserIds: Set<string>;
  onEditProfile: () => void;
  onOpenProfile: (uid: string) => void;
  onOpenCommunity: (communityId: string) => void;
  onOpenConversation: (conversationOrId: string | Conversation) => void;
  onExploreTopic: (topic: string) => void;
  onReportPost: (post: Post) => void;
  onReportUser: (uid: string, label: string) => void;
}

export function ProfileView({
  profileUser,
  currentUser,
  currentUserPrivate,
  posts,
  communities,
  joinedCommunityIds,
  followingIds,
  bookmarkedPostIds,
  blockedUserIds,
  mutedUserIds,
  onEditProfile,
  onOpenProfile,
  onOpenCommunity,
  onOpenConversation,
  onExploreTopic,
  onReportPost,
  onReportUser,
}: ProfileViewProps) {
  const isOwn = profileUser.uid === currentUser.uid;
  const isFollowing = followingIds.has(profileUser.uid);
  const isBlocked = blockedUserIds.has(profileUser.uid);
  const isMuted = mutedUserIds.has(profileUser.uid);

  const [activeTab, setActiveTab] = React.useState<
    'posts' | 'media' | 'orbit' | 'bookmarks' | 'followers' | 'following'
  >('posts');
  const [followersList, setFollowersList] = React.useState<UserPublic[]>([]);
  const [followingList, setFollowingList] = React.useState<UserPublic[]>([]);
  const [copied, setCopied] = React.useState(false);
  const [messagingPending, setMessagingPending] = React.useState(false);
  const [actionError, setActionError] = React.useState('');

  React.useEffect(() => {
    setActiveTab('posts');
    setActionError('');
    void fetchUserFollowersAndFollowing(profileUser.uid).then((res) => {
      setFollowersList(res.followers);
      setFollowingList(res.following);
    });
  }, [profileUser.uid]);

  const userPosts = React.useMemo(
    () =>
      posts.filter(
        (p) =>
          p.authorId === profileUser.uid &&
          (isOwn || p.visibility === 'public' || (p.visibility === 'followers' && isFollowing))
      ),
    [posts, profileUser.uid, isOwn, isFollowing]
  );

  const mediaPosts = React.useMemo(
    () => userPosts.filter((p) => p.mediaUrl && p.mediaType !== 'none'),
    [userPosts]
  );

  const bookmarkedPosts = React.useMemo(
    () => posts.filter((p) => bookmarkedPostIds.has(p.id)),
    [posts, bookmarkedPostIds]
  );

  const handleMessageClick = async () => {
    setMessagingPending(true);
    setActionError('');
    try {
      const conv = await getOrCreateConversation(currentUser, profileUser);
      onOpenConversation(conv);
    } catch (err) {
      setActionError(formatReadableError(err, 'Could not open conversation.'));
    } finally {
      setMessagingPending(false);
    }
  };

  const handleShareProfile = async () => {
    try {
      await navigator.clipboard.writeText(getOrbitShareUrl(`/?u=${profileUser.username}`));
      trackEvent('share', { content_type: 'profile' });
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Profile Header Card */}
      <div className="bg-white border border-[#EDE1E3] rounded-2xl overflow-hidden shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
        <div className="h-40 sm:h-48 bg-gradient-to-r from-[#FCEAEA] to-[#FFE5D6]/70 relative">
          {profileUser.coverUrl && (
            <img
              src={profileUser.coverUrl}
              alt={`${profileUser.displayName} cover`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
        </div>

        <div className="px-5 sm:px-7 pb-6">
          <div className="flex flex-wrap items-end justify-between gap-4 -mt-11 mb-4">
            <OrbitAvatar src={profileUser.avatarUrl} name={profileUser.displayName} size="xl" />

            <div className="flex flex-wrap items-center gap-2">
              {isOwn ? (
                <button
                  type="button"
                  onClick={onEditProfile}
                  className="px-4 py-2 rounded-xl border border-[#EDE1E3] bg-white hover:bg-[#FDF5F6] text-xs font-semibold text-[#1B1718] inline-flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit profile
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      void (isFollowing
                        ? unfollowUser(currentUser.uid, profileUser.uid)
                        : followUser(currentUser, profileUser.uid))
                    }
                    className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      isFollowing
                        ? 'border border-[#EDE1E3] bg-white text-[#1B1718] hover:bg-[#FDF5F6]'
                        : 'bg-[#D85465] hover:bg-[#C24253] text-white'
                    }`}
                  >
                    {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>

                  {!isBlocked && (
                    <button
                      type="button"
                      disabled={messagingPending}
                      onClick={() => void handleMessageClick()}
                      className="px-4 py-2 rounded-xl border border-[#EDE1E3] bg-white hover:bg-[#FDF5F6] text-xs font-semibold text-[#1B1718] inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {messagingPending ? 'Opening...' : 'Message'}
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => void handleShareProfile()}
                className="px-3 py-2 rounded-xl border border-[#EDE1E3] bg-white hover:bg-[#FDF5F6] text-xs font-medium text-[#6E6265] inline-flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                {copied ? 'Copied' : 'Share'}
              </button>

              {!isOwn && (
                <>
                  <button
                    type="button"
                    title={isMuted ? 'Unmute user' : 'Mute user'}
                    onClick={() =>
                      void (isMuted
                        ? unmuteUser(currentUser.uid, profileUser.uid)
                        : muteUser(currentUser.uid, profileUser.uid))
                    }
                    className={`p-2 rounded-xl border border-[#EDE1E3] text-xs ${
                      isMuted ? 'bg-[#FCEAEA] text-[#C24253]' : 'bg-white text-[#6E6265] hover:text-[#1B1718]'
                    }`}
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={isBlocked ? 'Unblock user' : 'Block user'}
                    onClick={() =>
                      void (isBlocked
                        ? unblockUser(currentUser.uid, profileUser.uid)
                        : blockUser(currentUser.uid, profileUser.uid))
                    }
                    className={`p-2 rounded-xl border border-[#EDE1E3] text-xs ${
                      isBlocked ? 'bg-red-50 text-red-600 border-red-200' : 'bg-white text-[#6E6265] hover:text-red-600'
                    }`}
                  >
                    <ShieldBan className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Report profile"
                    onClick={() => onReportUser(profileUser.uid, `@${profileUser.username}`)}
                    className="p-2 rounded-xl border border-[#EDE1E3] bg-white text-[#6E6265] hover:text-[#1B1718]"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-[#1B1718]">
              {profileUser.displayName}
            </h1>
            {profileUser.isPrivate && (
              <Lock className="w-4 h-4 text-[#6E6265]" aria-label="Private account" />
            )}
          </div>
          <p className="text-sm text-[#6E6265]">@{profileUser.username}</p>

          {actionError && (
            <div className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {actionError}
            </div>
          )}

          {profileUser.bio ? (
            <p className="mt-3 text-sm text-[#1B1718] leading-relaxed whitespace-pre-wrap max-w-2xl">
              {profileUser.bio}
            </p>
          ) : isOwn ? (
            <p className="mt-3 text-sm text-[#6E6265]">
              Your story starts here. Add a photo and introduce yourself.
            </p>
          ) : null}

          {/* Location, Website, DOB */}
          {(profileUser.location || profileUser.website || (isOwn && currentUserPrivate?.dob && currentUserPrivate?.showDob)) && (
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#6E6265]">
              {profileUser.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {profileUser.location}
                </span>
              )}
              {profileUser.website && (
                <a
                  href={profileUser.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#C44556] hover:underline"
                >
                  <Globe className="w-3.5 h-3.5" />
                  {profileUser.website.replace(/^https?:\/\//, '')}
                </a>
              )}
              {isOwn && currentUserPrivate?.dob && currentUserPrivate?.showDob && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {currentUserPrivate.dob}
                </span>
              )}
            </div>
          )}

          {/* Interests */}
          {profileUser.interests.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#6E6265]">
              <span className="font-medium text-[#1B1718]">Interests:</span>
              {profileUser.interests.map((interest, idx) => (
                <React.Fragment key={interest}>
                  <button
                    type="button"
                    onClick={() => onExploreTopic(interest)}
                    className="hover:text-[#C24253] hover:underline"
                  >
                    {interest}
                  </button>
                  {idx < profileUser.interests.length - 1 && <span aria-hidden="true">·</span>}
                </React.Fragment>
              ))}
            </div>
          )}

          {/* Counts */}
          <div className="mt-5 pt-4 border-t border-[#EDE1E3] flex items-center gap-6 text-sm tabular-nums">
            <button
              type="button"
              onClick={() => setActiveTab('posts')}
              className="hover:text-[#C24253]"
            >
              <span className="font-display font-bold text-[#1B1718]">{profileUser.postsCount}</span>{' '}
              <span className="text-[#6E6265]">Posts</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('followers')}
              className="hover:text-[#C24253]"
            >
              <span className="font-display font-bold text-[#1B1718]">{profileUser.followersCount}</span>{' '}
              <span className="text-[#6E6265]">Followers</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('following')}
              className="hover:text-[#C24253]"
            >
              <span className="font-display font-bold text-[#1B1718]">{profileUser.followingCount}</span>{' '}
              <span className="text-[#6E6265]">Following</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#FDF5F6] border border-[#EDE1E3] rounded-xl overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'posts', label: 'Posts' },
            { id: 'media', label: 'Media' },
            { id: 'orbit', label: 'My Orbit' },
            ...(isOwn ? [{ id: 'bookmarks' as const, label: 'Bookmarks' }] : []),
            { id: 'followers', label: 'Followers' },
            { id: 'following', label: 'Following' },
          ] as Array<{ id: 'posts' | 'media' | 'orbit' | 'bookmarks' | 'followers' | 'following'; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === t.id
                ? 'bg-white text-[#1B1718] shadow-xs'
                : 'text-[#6E6265] hover:text-[#1B1718]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'posts' && (
        <div className="space-y-4">
          {userPosts.length === 0 ? (
            <EmptyState
              title={isOwn ? 'Your story starts here.' : 'No posts yet'}
              description={
                isOwn
                  ? 'Add a photo and introduce yourself, or publish your first update.'
                  : `${profileUser.displayName} hasn't shared any visible posts yet.`
              }
              illustration="feed"
            />
          ) : (
            userPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={currentUser}
                isBookmarked={bookmarkedPostIds.has(post.id)}
                onOpenProfile={onOpenProfile}
                onOpenCommunity={onOpenCommunity}
                onSearchTag={onExploreTopic}
                onReportPost={onReportPost}
              />
            ))
          )}
        </div>
      )}

      {activeTab === 'media' && (
        mediaPosts.length === 0 ? (
          <EmptyState
            title="No media shared yet"
            description="Photos and videos posted on ORBIT will appear in this gallery."
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {mediaPosts.map((p) => (
              <div
                key={p.id}
                className="aspect-square rounded-xl overflow-hidden border border-[#EDE1E3] bg-[#FDF5F6]"
              >
                {p.mediaType === 'video' ? (
                  <video src={p.mediaUrl} controls className="w-full h-full object-cover" />
                ) : (
                  <img
                    src={p.mediaUrl}
                    alt={p.content || 'Media'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            ))}
          </div>
        )
      )}

      {activeTab === 'orbit' && (
        <MyOrbitView
          centerUser={profileUser}
          currentUser={currentUser}
          communities={communities}
          joinedCommunityIds={joinedCommunityIds}
          posts={posts}
          onOpenProfile={onOpenProfile}
          onOpenCommunity={onOpenCommunity}
          onExploreTopic={onExploreTopic}
          onGoExplore={() => onExploreTopic('')}
        />
      )}

      {activeTab === 'bookmarks' && isOwn && (
        bookmarkedPosts.length === 0 ? (
          <EmptyState
            title="No saved posts yet"
            description="Bookmark posts across your feed or Explore to revisit them anytime."
          />
        ) : (
          <div className="space-y-4">
            {bookmarkedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={currentUser}
                isBookmarked
                onOpenProfile={onOpenProfile}
                onOpenCommunity={onOpenCommunity}
                onSearchTag={onExploreTopic}
                onReportPost={onReportPost}
              />
            ))}
          </div>
        )
      )}

      {(activeTab === 'followers' || activeTab === 'following') && (
        <div className="bg-white border border-[#EDE1E3] rounded-2xl p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
          <h2 className="font-display text-sm font-bold text-[#1B1718] mb-4 capitalize">
            {activeTab}
          </h2>
          {(activeTab === 'followers' ? followersList : followingList).length === 0 ? (
            <p className="text-sm text-[#6E6265]">
              {activeTab === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
            </p>
          ) : (
            <div className="divide-y divide-[#EDE1E3]">
              {(activeTab === 'followers' ? followersList : followingList).map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => onOpenProfile(u.uid)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FDF5F6] px-2 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1B1718] truncate">{u.displayName}</p>
                      <p className="text-xs text-[#6E6265] truncate">@{u.username}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
