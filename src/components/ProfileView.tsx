import React from 'react';
import {
  Bookmark,
  Calendar,
  ChevronRight,
  Edit3,
  Flag,
  Gift,
  Globe,
  HelpCircle,
  Lock,
  Mail,
  MapPin,
  MessageSquareText,
  Orbit,
  Settings,
  Share2,
  ShieldBan,
  UserCheck,
  UserPlus,
  VolumeX,
  X,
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
import { fetchUserPublicReferralBadges } from '../lib/referralApi';
import { formatReadableError, getOrbitShareUrl, ORBIT_DOMAIN, resolveMediaUrl } from '../lib/validation';
import type {
  Community,
  Conversation,
  Post,
  ReferralRewardKey,
  UserPrivateInfo,
  UserPublic,
} from '../types/orbit';
import { EmptyState, OrbitAvatar } from './OrbitBrand';
import { MyOrbitView } from './MyOrbitView';
import { PostCard } from './PostCard';
import {
  ProfileReferralBadgesRow,
  hasExclusiveFrame,
  hasVipDecoration,
} from './ReferralBadges';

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
  isGuest?: boolean;
  onRequireAuth?: (action: string) => void;
  onEditProfile: () => void;
  onOpenSettings?: () => void;
  onOpenInvite?: () => void;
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
  isGuest = false,
  onRequireAuth,
  onEditProfile,
  onOpenSettings,
  onOpenInvite,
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
    'posts' | 'orbit' | 'bookmarks' | 'followers' | 'following' | 'communities'
  >('posts');
  const [followersList, setFollowersList] = React.useState<UserPublic[]>([]);
  const [followingList, setFollowingList] = React.useState<UserPublic[]>([]);
  const [copied, setCopied] = React.useState(false);
  const [messagingPending, setMessagingPending] = React.useState(false);
  const [actionError, setActionError] = React.useState('');
  const [helpOpen, setHelpOpen] = React.useState(false);
  const [referralRewards, setReferralRewards] = React.useState<ReferralRewardKey[]>([]);

  React.useEffect(() => {
    setActiveTab('posts');
    setActionError('');
    if (isOwn && isGuest) {
      setFollowersList([]);
      setFollowingList([]);
      setReferralRewards([]);
      return;
    }
    let active = true;
    void fetchUserPublicReferralBadges(profileUser.uid).then((rewards) => {
      if (active) setReferralRewards(rewards);
    });
    void fetchUserFollowersAndFollowing(profileUser.uid)
      .then((res) => {
        if (!active) return;
        setFollowersList(res.followers);
        setFollowingList(res.following);
      })
      .catch(() => {
        if (!active) return;
        setFollowersList([]);
        setFollowingList([]);
      });
    return () => {
      active = false;
    };
  }, [profileUser.uid, isOwn, isGuest]);

  const userPosts = React.useMemo(
    () =>
      posts.filter(
        (p) =>
          p.authorId === profileUser.uid &&
          (isOwn || p.visibility === 'public' || (p.visibility === 'followers' && isFollowing))
      ),
    [posts, profileUser.uid, isOwn, isFollowing]
  );

  const bookmarkedPosts = React.useMemo(
    () => posts.filter((p) => bookmarkedPostIds.has(p.id)),
    [posts, bookmarkedPostIds]
  );

  const joinedCommunitiesList = React.useMemo(
    () =>
      isOwn
        ? communities.filter((c) => joinedCommunityIds.has(c.id))
        : communities.filter((c) => c.ownerId === profileUser.uid),
    [communities, joinedCommunityIds, isOwn, profileUser.uid]
  );

  const handleMessageClick = async () => {
    if (isGuest) {
      onRequireAuth?.(`message @${profileUser.username}`);
      return;
    }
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
    <div className="orbit-fade-up space-y-5">
      {/* Top Profile Card (Matching Reference Screen 6) */}
      <div
        className={`relative bg-[var(--bg-card)] border rounded-3xl overflow-hidden shadow-[0_16px_40px_-18px_rgba(0,0,0,0.75)] ${
          hasVipDecoration(referralRewards)
            ? 'border-teal-400/50 shadow-[0_0_32px_-8px_rgba(45,212,191,0.4)]'
            : 'border-[var(--border-color)]'
        }`}
      >
        {hasVipDecoration(referralRewards) && (
          <div
            aria-hidden="true"
            className="h-1 w-full bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400"
          />
        )}
        {/* Optional subtle cover banner */}
        {profileUser.coverUrl ? (
          <div className="h-32 sm:h-40 relative bg-[var(--bg-card-elevated)]">
            <img
              src={resolveMediaUrl(profileUser.coverUrl)}
              alt={`${profileUser.displayName} cover`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-card)] via-transparent to-black/30" />
          </div>
        ) : (
          <div className="h-14 bg-gradient-to-r from-[#241321] via-[#171522] to-[var(--bg-card)]" />
        )}

        <div className="px-5 sm:px-7 pb-6">
          {/* Top-right Settings Gear + Edit Action */}
          <div className="flex items-start justify-between gap-4 -mt-8 mb-4">
            <div
              className={
                hasExclusiveFrame(referralRewards)
                  ? 'rounded-full p-1 bg-gradient-to-tr from-fuchsia-500 via-pink-400 to-amber-300 shadow-[0_0_24px_-4px_rgba(232,121,249,0.55)]'
                  : ''
              }
            >
              <OrbitAvatar
                src={profileUser.avatarUrl}
                name={profileUser.displayName}
                size="xl"
                orbitRing={!hasExclusiveFrame(referralRewards)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-9">
              {isOwn ? (
                isGuest ? (
                  <button
                    type="button"
                    onClick={() => onRequireAuth?.('create and customize an ORBIT profile')}
                    className="px-4 py-2 rounded-2xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    Sign in / Create Account
                  </button>
                ) : (
                  <>
                    {onOpenInvite && (
                      <button
                        type="button"
                        onClick={onOpenInvite}
                        className="px-3.5 py-2 rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 hover:bg-[var(--accent-primary)]/25 text-xs font-semibold text-[var(--accent-soft)] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Gift className="w-3.5 h-3.5" />
                        Invite &amp; Earn
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onEditProfile}
                      className="px-3.5 py-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card-elevated)] hover:bg-[var(--subtle-overlay-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[var(--accent-soft)]" />
                      Edit profile
                    </button>
                    {onOpenSettings && (
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        aria-label="Settings"
                        className="w-9 h-9 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card-elevated)] hover:bg-[var(--subtle-overlay-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                    )}
                  </>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (isGuest) {
                        onRequireAuth?.(`follow @${profileUser.username}`);
                        return;
                      }
                      void (isFollowing
                        ? unfollowUser(currentUser.uid, profileUser.uid)
                        : followUser(currentUser, profileUser.uid));
                    }}
                    className={`px-4 py-2 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      isFollowing
                        ? 'border border-[var(--border-color)] bg-[var(--bg-card-elevated)] text-[var(--text-primary)] hover:bg-[var(--subtle-overlay-strong)]'
                        : 'orbit-gradient-btn text-white'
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
                      className="px-4 py-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card-elevated)] hover:bg-[var(--subtle-overlay-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <Mail className="w-3.5 h-3.5 text-[var(--accent-soft)]" />
                      {messagingPending ? 'Opening...' : 'Message'}
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => void handleShareProfile()}
                aria-label="Share profile"
                className="px-3 py-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card-elevated)] hover:bg-[var(--subtle-overlay-strong)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                {copied ? 'Copied' : 'Share'}
              </button>

              {!isOwn && (
                <>
                  <button
                    type="button"
                    title={isMuted ? 'Unmute user' : 'Mute user'}
                    onClick={() => {
                      if (isGuest) {
                        onRequireAuth?.('mute accounts');
                        return;
                      }
                      void (isMuted
                        ? unmuteUser(currentUser.uid, profileUser.uid)
                        : muteUser(currentUser.uid, profileUser.uid));
                    }}
                    className={`w-9 h-9 rounded-2xl border flex items-center justify-center text-xs ${
                      isMuted
                        ? 'bg-[var(--accent-tint-strong)] border-[var(--accent-border)] text-[var(--accent-soft)]'
                        : 'border-[var(--border-color)] bg-[var(--bg-card-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={isBlocked ? 'Unblock user' : 'Block user'}
                    onClick={() => {
                      if (isGuest) {
                        onRequireAuth?.('block accounts');
                        return;
                      }
                      void (isBlocked
                        ? unblockUser(currentUser.uid, profileUser.uid)
                        : blockUser(currentUser.uid, profileUser.uid));
                    }}
                    className={`w-9 h-9 rounded-2xl border flex items-center justify-center text-xs ${
                      isBlocked
                        ? 'bg-red-500/20 text-red-300 border-red-500/40'
                        : 'border-[var(--border-color)] bg-[var(--bg-card-elevated)] text-[var(--text-secondary)] hover:text-red-300'
                    }`}
                  >
                    <ShieldBan className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Report profile"
                    onClick={() => {
                      if (isGuest) {
                        onRequireAuth?.('report accounts');
                        return;
                      }
                      onReportUser(profileUser.uid, `@${profileUser.username}`);
                    }}
                    className="w-9 h-9 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)]">
              {profileUser.displayName}
            </h1>
            {profileUser.isPrivate && (
              <Lock className="w-4 h-4 text-[var(--text-secondary)]" aria-label="Private account" />
            )}
          </div>
          <p className="text-sm text-[var(--text-secondary)]">@{profileUser.username}</p>

          <ProfileReferralBadgesRow unlockedRewards={referralRewards} />

          {actionError && (
            <div className="mt-3 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-300">
              {actionError}
            </div>
          )}

          {profileUser.bio ? (
            <p className="mt-2.5 text-sm text-white/90 leading-relaxed whitespace-pre-wrap max-w-2xl">
              {profileUser.bio}
            </p>
          ) : isOwn ? (
            <p className="mt-2.5 text-sm text-[var(--text-secondary)]">
              Add a bio to let real people on ORBIT know what you're about.
            </p>
          ) : null}

          {(profileUser.location ||
            profileUser.website ||
            (isOwn && currentUserPrivate?.dob && currentUserPrivate?.showDob)) && (
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
              {profileUser.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[var(--accent-soft)]" />
                  {profileUser.location}
                </span>
              )}
              {profileUser.website && (
                <a
                  href={profileUser.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--accent-soft)] hover:underline"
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

          {/* 3-Column Real Stat Strip (Matching Screen 6: Followers | Following | Communities) */}
          <div className="mt-5 pt-4 border-t border-[var(--border-color)] grid grid-cols-3 gap-2 text-center tabular-nums">
            <button
              type="button"
              onClick={() => setActiveTab('followers')}
              className="py-1.5 rounded-2xl hover:bg-[var(--subtle-overlay)] transition-colors"
            >
              <p className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                {profileUser.followersCount}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">Followers</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('following')}
              className="py-1.5 rounded-2xl hover:bg-[var(--subtle-overlay)] transition-colors"
            >
              <p className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                {profileUser.followingCount}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">Following</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('communities')}
              className="py-1.5 rounded-2xl hover:bg-[var(--subtle-overlay)] transition-colors"
            >
              <p className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                {joinedCommunitiesList.length}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">Communities</p>
            </button>
          </div>
        </div>
      </div>

      {/* My Interests Card (Matching Screen 6) */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
            {isOwn ? 'My Interests' : 'Interests'}
          </h2>
          {isOwn && !isGuest && (
            <button
              type="button"
              onClick={onEditProfile}
              aria-label="Edit interests"
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] p-1"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
        {profileUser.interests.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            {isOwn && !isGuest
              ? 'Add interests in Edit Profile so people with similar vibes can discover you.'
              : 'No interests listed yet.'}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {profileUser.interests.map((interest) => (
              <button
                key={interest}
                type="button"
                onClick={() => onExploreTopic(interest)}
                className="px-3 py-1.5 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-color)] hover:border-[var(--accent-border)] text-xs font-medium text-[var(--text-primary)] transition-colors"
              >
                {interest}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Profile Action List Card (Matching Screen 6 Menu Rows) */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl divide-y divide-[var(--border-subtle)] overflow-hidden">
        {isOwn && (
          <button
            type="button"
            onClick={() => {
              if (isGuest) {
                onRequireAuth?.('view saved posts');
                return;
              }
              setActiveTab('bookmarks');
            }}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[var(--subtle-overlay)] transition-colors text-left"
          >
            <span className="inline-flex items-center gap-3 text-sm font-medium text-[var(--text-primary)]">
              <Bookmark className="w-4 h-4 text-[var(--accent-soft)]" />
              <span>Saved Posts</span>
            </span>
            <span className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
              {!isGuest && <span>{bookmarkedPosts.length}</span>}
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('posts')}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[var(--subtle-overlay)] transition-colors text-left"
        >
          <span className="inline-flex items-center gap-3 text-sm font-medium text-[var(--text-primary)]">
            <MessageSquareText className="w-4 h-4 text-[var(--accent-soft)]" />
            <span>Discussions &amp; Thoughts</span>
          </span>
          <span className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
            <span>{userPosts.length}</span>
            <ChevronRight className="w-4 h-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('orbit')}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[var(--subtle-overlay)] transition-colors text-left"
        >
          <span className="inline-flex items-center gap-3 text-sm font-medium text-[var(--text-primary)]">
            <Orbit className="w-4 h-4 text-[var(--accent-soft)]" />
            <span>Personal Orbit Map</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
        </button>

        {isOwn && onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[var(--subtle-overlay)] transition-colors text-left"
          >
            <span className="inline-flex items-center gap-3 text-sm font-medium text-[var(--text-primary)]">
              <Settings className="w-4 h-4 text-[var(--accent-soft)]" />
              <span>Settings &amp; Privacy</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[var(--subtle-overlay)] transition-colors text-left"
        >
          <span className="inline-flex items-center gap-3 text-sm font-medium text-[var(--text-primary)]">
            <HelpCircle className="w-4 h-4 text-[var(--accent-soft)]" />
            <span>Help &amp; Support</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
        </button>
      </div>

      {/* Active Section Content */}
      {activeTab === 'posts' && (
        <div className="space-y-4">
          {userPosts.length === 0 ? (
            <EmptyState
              title={isOwn ? 'No discussions yet' : 'No posts yet'}
              description={
                isOwn
                  ? 'Share a thought, feeling, question, or public update on ORBIT.'
                  : `${profileUser.displayName} hasn't shared any visible posts yet.`
              }
            />
          ) : (
            userPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={currentUser}
                isBookmarked={bookmarkedPostIds.has(post.id)}
                isGuest={isGuest}
                onRequireAuth={onRequireAuth}
                onOpenProfile={onOpenProfile}
                onOpenCommunity={onOpenCommunity}
                onSearchTag={onExploreTopic}
                onReportPost={onReportPost}
              />
            ))
          )}
        </div>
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

      {activeTab === 'bookmarks' && isOwn && !isGuest && (
        bookmarkedPosts.length === 0 ? (
          <EmptyState
            title="No saved posts yet"
            description="Bookmark discussions in Discover or Communities to revisit them anytime."
          />
        ) : (
          <div className="space-y-4">
            {bookmarkedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={currentUser}
                isBookmarked
                isGuest={isGuest}
                onRequireAuth={onRequireAuth}
                onOpenProfile={onOpenProfile}
                onOpenCommunity={onOpenCommunity}
                onSearchTag={onExploreTopic}
                onReportPost={onReportPost}
              />
            ))}
          </div>
        )
      )}

      {activeTab === 'communities' && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5">
          <h2 className="font-display text-sm font-bold text-[var(--text-primary)] mb-4">
            Communities ({joinedCommunitiesList.length})
          </h2>
          {joinedCommunitiesList.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">No communities joined yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {joinedCommunitiesList.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onOpenCommunity(c.id)}
                  className="p-3.5 rounded-2xl bg-[var(--bg-card-elevated)] border border-[var(--border-color)] hover:border-[var(--accent-border)] text-left transition-colors"
                >
                  <p className="text-sm font-bold text-[var(--text-primary)] truncate">{c.name}</p>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                    {c.category} · {c.membersCount} {c.membersCount === 1 ? 'member' : 'members'}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {(activeTab === 'followers' || activeTab === 'following') && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5">
          <h2 className="font-display text-sm font-bold text-[var(--text-primary)] mb-4 capitalize">
            {activeTab}
          </h2>
          {(activeTab === 'followers' ? followersList : followingList).length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              {activeTab === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {(activeTab === 'followers' ? followersList : followingList).map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => onOpenProfile(u.uid)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--subtle-overlay)] px-2 rounded-2xl transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="sm" orbitRing={false} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{u.displayName}</p>
                      <p className="text-xs text-[var(--text-secondary)] truncate">@{u.username}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Help & Support Modal */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--bg-sidebar)] border border-[var(--border-color)] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">Help &amp; Support</h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="p-1.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--subtle-overlay-strong)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
              <p className="text-[var(--text-primary)] font-semibold">ORBIT — Connect. Chat. Belong.</p>
              <p>
                Every account, message, community, and live room on ORBIT connects real registered people on <span className="text-[var(--accent-soft)]">{ORBIT_DOMAIN}</span>.
              </p>
              <p>
                Need privacy or safety controls? Open <span className="text-[var(--text-primary)] font-medium">Settings &amp; Privacy</span> to manage message requests, blocked/muted accounts, or account visibility, or use the report action on any post, user, or chat.
              </p>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="px-4 py-2 rounded-2xl orbit-gradient-btn text-white text-xs font-semibold"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
