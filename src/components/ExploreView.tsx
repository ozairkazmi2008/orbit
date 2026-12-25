import React from 'react';
import {
  AlertCircle,
  Bookmark,
  Flame,
  Hash,
  Heart,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import {
  deduplicateUsers,
  followUser,
  getOrCreateConversation,
  searchRegisteredUsers,
  unfollowUser,
} from '../lib/orbitApi';
import { formatReadableError, resolveMediaUrl } from '../lib/validation';
import type { Community, Conversation, Post, UserPublic } from '../types/orbit';
import { EmptyState, OrbitAvatar } from './OrbitBrand';
import { PostCard } from './PostCard';
import { PostComposer } from './PostComposer';

interface ExploreViewProps {
  currentUser: UserPublic;
  allUsers: UserPublic[];
  usersLoading?: boolean;
  usersError?: string;
  posts: Post[];
  communities: Community[];
  followingIds: Set<string>;
  bookmarkedPostIds: Set<string>;
  blockedUserIds: Set<string>;
  presenceMap?: Record<string, boolean>;
  initialQuery?: string;
  isGuest?: boolean;
  onRequireAuth?: (action: string) => void;
  onRefreshUsers?: () => Promise<void>;
  onOpenProfile: (uid: string) => void;
  onOpenCommunity: (communityId: string) => void;
  onOpenConversation?: (conversation: Conversation) => void;
  onReportPost: (post: Post) => void;
}

export function ExploreView({
  currentUser,
  allUsers,
  usersLoading = false,
  usersError = '',
  posts,
  communities,
  followingIds,
  bookmarkedPostIds,
  blockedUserIds,
  presenceMap = {},
  initialQuery = '',
  isGuest = false,
  onRequireAuth,
  onRefreshUsers,
  onOpenProfile,
  onOpenCommunity,
  onOpenConversation,
  onReportPost,
}: ExploreViewProps) {
  const [searchQuery, setSearchQuery] = React.useState(initialQuery);
  const [showFilters, setShowFilters] = React.useState(Boolean(initialQuery));
  const [tab, setTab] = React.useState<'discover' | 'people' | 'trending' | 'discussions'>(
    initialQuery ? 'trending' : 'discover'
  );
  const [selectedInterest, setSelectedInterest] = React.useState<string>('All');
  const [showComposer, setShowComposer] = React.useState(false);
  const [backendSearchUsers, setBackendSearchUsers] = React.useState<UserPublic[] | null>(null);
  const [searchingUsers, setSearchingUsers] = React.useState(false);
  const [searchUsersError, setSearchUsersError] = React.useState('');
  const [refreshing, setRefreshing] = React.useState(false);
  const [followPendingUid, setFollowPendingUid] = React.useState<string | null>(null);
  const [chatPendingUid, setChatPendingUid] = React.useState<string | null>(null);
  const [skippedUids, setSkippedUids] = React.useState<string[]>([]);

  const savedStorageKey = `orbit_saved_profiles_${currentUser.uid}`;
  const [savedProfileIds, setSavedProfileIds] = React.useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(savedStorageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(savedStorageKey);
      setSavedProfileIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setSavedProfileIds([]);
    }
  }, [savedStorageKey]);

  React.useEffect(() => {
    if (initialQuery) {
      setSearchQuery(initialQuery);
      setShowFilters(true);
      setTab('trending');
    }
  }, [initialQuery]);

  const term = searchQuery.trim().toLowerCase().replace(/^#/, '').replace(/^@/, '');

  React.useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setBackendSearchUsers(null);
      setSearchUsersError('');
      setSearchingUsers(false);
      return;
    }

    let active = true;
    setSearchingUsers(true);
    setSearchUsersError('');
    const timer = setTimeout(() => {
      trackEvent('search', { search_term: trimmed.slice(0, 80) });
      void searchRegisteredUsers(trimmed)
        .then((res) => {
          if (!active) return;
          setBackendSearchUsers(res);
          setSearchingUsers(false);
        })
        .catch((err) => {
          if (!active) return;
          setSearchUsersError(formatReadableError(err, 'Search failed. Please try again.'));
          setSearchingUsers(false);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const currentInterestsSet = React.useMemo(
    () => new Set((currentUser.interests || []).map((i) => i.toLowerCase())),
    [currentUser.interests]
  );

  // Real registered users prioritized by shared interests with the current user
  const matchingUsers = React.useMemo(() => {
    const sourceUsers =
      term && backendSearchUsers !== null
        ? deduplicateUsers([...backendSearchUsers, ...allUsers])
        : deduplicateUsers(allUsers);

    const eligible = sourceUsers.filter(
      (u) => u.uid !== currentUser.uid && !blockedUserIds.has(u.uid)
    );

    const filtered = eligible.filter((u) => {
      const matchesInterest =
        selectedInterest === 'All' ||
        (u.interests || []).some((i) => i.toLowerCase() === selectedInterest.toLowerCase());
      if (!matchesInterest) return false;
      if (!term) return true;
      return (
        u.username.toLowerCase().includes(term) ||
        u.displayName.toLowerCase().includes(term) ||
        (u.bio || '').toLowerCase().includes(term) ||
        (u.location || '').toLowerCase().includes(term) ||
        (u.interests || []).some((i) => i.toLowerCase().includes(term))
      );
    });

    return [...filtered].sort((a, b) => {
      const sharedA = (a.interests || []).filter((i) =>
        currentInterestsSet.has(i.toLowerCase())
      ).length;
      const sharedB = (b.interests || []).filter((i) =>
        currentInterestsSet.has(i.toLowerCase())
      ).length;
      if (sharedB !== sharedA) return sharedB - sharedA;
      return (b.avatarUrl ? 1 : 0) - (a.avatarUrl ? 1 : 0);
    });
  }, [
    allUsers,
    backendSearchUsers,
    blockedUserIds,
    currentUser.uid,
    term,
    selectedInterest,
    currentInterestsSet,
  ]);

  const availableInterests = React.useMemo(() => {
    const set = new Set<string>(currentUser.interests || []);
    for (const u of allUsers) {
      for (const int of u.interests || []) set.add(int);
    }
    return ['All', ...Array.from(set).slice(0, 12)];
  }, [allUsers, currentUser.interests]);

  const deckUsers = React.useMemo(
    () => matchingUsers.filter((u) => !skippedUids.includes(u.uid)),
    [matchingUsers, skippedUids]
  );

  const featuredUser = deckUsers[0] || null;

  const matchingPosts = React.useMemo(() => {
    const publicPosts = posts.filter((p) => p.visibility === 'public');
    if (!term) return publicPosts;
    return publicPosts.filter(
      (p) =>
        p.content.toLowerCase().includes(term) ||
        p.authorUsername.toLowerCase().includes(term) ||
        p.authorName.toLowerCase().includes(term) ||
        p.hashtags.some((h) => h.toLowerCase().includes(term))
    );
  }, [posts, term]);

  const trendingPosts = React.useMemo(() => {
    return [...matchingPosts].sort((a, b) => {
      const scoreA = a.likesCount + a.commentsCount * 2;
      const scoreB = b.likesCount + b.commentsCount * 2;
      if (scoreB !== scoreA) return scoreB - scoreA;
      const ta = a.createdAt ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
  }, [matchingPosts]);

  const trendingTags = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of posts) {
      for (const tag of p.hashtags) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [posts]);

  const handleManualRefresh = async () => {
    if (!onRefreshUsers || refreshing) return;
    setRefreshing(true);
    try {
      await onRefreshUsers();
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggleFollow = async (targetUid: string, isFollowing: boolean) => {
    if (isGuest) {
      onRequireAuth?.('follow people');
      return;
    }
    setFollowPendingUid(targetUid);
    setSearchUsersError('');
    try {
      if (isFollowing) {
        await unfollowUser(currentUser.uid, targetUid);
      } else {
        await followUser(currentUser, targetUid);
      }
    } catch (err) {
      setSearchUsersError(formatReadableError(err, 'Could not update follow status.'));
    } finally {
      setFollowPendingUid(null);
    }
  };

  const handleConnectAndMessage = async (target: UserPublic) => {
    if (isGuest) {
      onRequireAuth?.(`connect with @${target.username}`);
      return;
    }
    setChatPendingUid(target.uid);
    setSearchUsersError('');
    try {
      if (!followingIds.has(target.uid)) {
        await followUser(currentUser, target.uid).catch(() => {});
      }
      if (onOpenConversation) {
        const conv = await getOrCreateConversation(currentUser, target);
        onOpenConversation(conv);
      } else {
        onOpenProfile(target.uid);
      }
    } catch (err) {
      setSearchUsersError(formatReadableError(err, 'Could not start conversation.'));
    } finally {
      setChatPendingUid(null);
    }
  };

  const handleToggleSaveProfile = (uid: string) => {
    setSavedProfileIds((prev) => {
      const next = prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid];
      try {
        localStorage.setItem(savedStorageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSkipUser = (uid: string) => {
    setSkippedUids((prev) => (prev.includes(uid) ? prev : [...prev, uid]));
  };

  const activeUsersError = searchUsersError || usersError;
  const isPeopleBusy = usersLoading || searchingUsers || refreshing;
  const displayedDiscussions = tab === 'trending' ? trendingPosts : matchingPosts;

  return (
    <div className="orbit-fade-up space-y-5">
      {/* Discover Header (Matching Reference Screen 2) */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-6 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.75)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Sparkles className="w-5 h-5 text-[var(--accent-primary)] shrink-0 mt-1" />
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                Discover
              </h1>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Find people who vibe with you
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-label="Toggle search and filters"
              className={`w-10 h-10 rounded-2xl border flex items-center justify-center transition-colors ${
                showFilters
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--accent-soft)]'
                  : 'border-[var(--border-color)] bg-[var(--bg-card-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  onRequireAuth?.('start a public discussion');
                  return;
                }
                setShowComposer((v) => !v);
                setTab('discussions');
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-2xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span className="hidden sm:inline">Start Discussion</span>
              <span className="sm:hidden">Post</span>
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="mt-4 flex items-center gap-1.5 p-1 bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] rounded-2xl overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'discover', label: 'Discover' },
              { id: 'people', label: `All People (${matchingUsers.length})` },
              { id: 'trending', label: 'Trending' },
              { id: 'discussions', label: 'Discussions' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                tab === item.id
                  ? 'orbit-gradient-btn text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-[var(--border-color)] space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--accent-soft)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search people, @username, interests, or #topics..."
                className="w-full pl-10 pr-10 py-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-sidebar)] text-sm text-white placeholder:text-[var(--text-secondary)]/70 focus:border-[var(--accent-primary)] focus:outline-none"
              />
              {searchingUsers && (
                <Loader2 className="w-4 h-4 text-[var(--accent-primary)] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
              )}
            </div>

            {availableInterests.length > 1 && (tab === 'discover' || tab === 'people') && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {availableInterests.map((interest) => (
                  <button
                    key={interest}
                    type="button"
                    onClick={() => setSelectedInterest(interest)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
                      selectedInterest === interest
                        ? 'orbit-gradient-btn text-white'
                        : 'bg-[var(--bg-card-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {interest}
                  </button>
                ))}
              </div>
            )}

            {trendingTags.length > 0 && (tab === 'trending' || tab === 'discussions') && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)] inline-flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  Topics:
                </span>
                {trendingTags.map(([tag, count]) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSearchQuery(`#${tag}`)}
                    className="px-2.5 py-1 rounded-full bg-[var(--bg-card-elevated)] hover:bg-[var(--accent-tint-strong)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--accent-soft)] transition-colors"
                  >
                    #{tag} <span className="text-[var(--text-secondary)] tabular-nums">· {count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {showComposer && !isGuest && (
        <div className="orbit-fade-up">
          <PostComposer
            currentUser={currentUser}
            isGuest={isGuest}
            onRequireAuth={onRequireAuth}
            onPostCreated={() => setShowComposer(false)}
          />
        </div>
      )}

      {activeUsersError && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{activeUsersError}</span>
          </div>
          {onRefreshUsers && (
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-medium text-[var(--text-primary)] hover:bg-white/15 shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* TAB 1: DISCOVER PEOPLE DECK (Matching Screen 2!) */}
      {tab === 'discover' && (
        isPeopleBusy && matchingUsers.length === 0 ? (
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl py-16 flex items-center justify-center gap-2.5 text-sm text-[var(--text-secondary)]">
            <Loader2 className="w-4 h-4 text-[var(--accent-primary)] animate-spin" />
            <span>Loading real ORBIT members...</span>
          </div>
        ) : !featuredUser ? (
          <EmptyState
            title={
              skippedUids.length > 0 && matchingUsers.length > 0
                ? 'You have browsed everyone for now'
                : 'No other registered people yet'
            }
            description={
              skippedUids.length > 0 && matchingUsers.length > 0
                ? 'Reset your deck to see all registered ORBIT members again, or check out public discussions.'
                : 'ORBIT only shows real registered people. As new members join, they will appear here automatically.'
            }
            action={
              skippedUids.length > 0 && matchingUsers.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSkippedUids([])}
                  className="px-5 py-2.5 rounded-2xl orbit-gradient-btn text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  Review People Again
                </button>
              ) : onRefreshUsers ? (
                <button
                  type="button"
                  onClick={() => void handleManualRefresh()}
                  className="px-5 py-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card-elevated)] text-[var(--text-primary)] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[var(--hover-background)]"
                >
                  <RefreshCw className="w-4 h-4" />
                  Refresh Directory
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="max-w-md mx-auto space-y-5">
            {/* Large Featured Discovery Card */}
            <div className="relative rounded-[28px] overflow-hidden bg-[#161621] border border-[var(--border-color)] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] min-h-[420px] sm:min-h-[460px] flex flex-col justify-between">
              {/* Real Profile Photo or Clean Initial Backdrop */}
              {featuredUser.avatarUrl ? (
                <img
                  src={resolveMediaUrl(featuredUser.avatarUrl)}
                  alt={featuredUser.displayName}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-[#281624] via-[#171722] to-[#111118] flex items-center justify-center">
                  <div className="w-28 h-28 rounded-full bg-[var(--accent-tint)] border border-[var(--accent-border)] flex items-center justify-center">
                    <span className="font-display text-4xl font-extrabold text-[var(--accent-soft)]">
                      {(featuredUser.displayName || featuredUser.username || 'O')
                        .charAt(0)
                        .toUpperCase()}
                    </span>
                  </div>
                </div>
              )}

              {/* Contrast Scrim */}
              <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-primary)] via-[var(--bg-primary)]/35 to-black/20 pointer-events-none" />

              {/* Top Bar inside Card: Real Online Indicator (only when genuine Firestore presence confirms online) */}
              <div className="relative z-10 p-4 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-white/75 tabular-nums">
                  {deckUsers.length} {deckUsers.length === 1 ? 'person' : 'people'}
                </span>
                {presenceMap[featuredUser.uid] === true && (
                  <span className="px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-[var(--border-color)] text-xs font-semibold text-white inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
                    Online
                  </span>
                )}
              </div>

              {/* Bottom Identity Overlay */}
              <div className="relative z-10 p-5 mt-auto flex items-end justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpenProfile(featuredUser.uid)}
                  className="text-left min-w-0 flex-1"
                >
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-2xl font-extrabold text-[var(--text-primary)] truncate">
                      {featuredUser.displayName}
                    </h2>
                    {featuredUser.isPrivate && (
                      <Lock className="w-4 h-4 text-white/75 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-white/80 font-medium mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>@{featuredUser.username}</span>
                    {featuredUser.location && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[var(--accent-soft)]" />
                          {featuredUser.location}
                        </span>
                      </>
                    )}
                  </p>
                  {featuredUser.bio && (
                    <p className="mt-2 text-xs text-white/85 line-clamp-2 leading-relaxed">
                      {featuredUser.bio}
                    </p>
                  )}
                  {featuredUser.interests.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {featuredUser.interests.slice(0, 4).map((int) => (
                        <span
                          key={int}
                          className="px-2.5 py-1 rounded-xl bg-black/55 backdrop-blur-md border border-[var(--border-color)] text-[11px] font-medium text-white/95"
                        >
                          {int}
                        </span>
                      ))}
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  disabled={followPendingUid === featuredUser.uid}
                  onClick={() =>
                    void handleToggleFollow(featuredUser.uid, followingIds.has(featuredUser.uid))
                  }
                  aria-label={
                    followingIds.has(featuredUser.uid) ? 'Following' : 'Follow / Like profile'
                  }
                  className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 ${
                    followingIds.has(featuredUser.uid)
                      ? 'bg-[var(--accent-primary)] text-[var(--button-primary-text)] shadow-lg shadow-pink-500/40'
                      : 'bg-white text-[var(--accent-primary)] hover:scale-105 shadow-lg'
                  }`}
                >
                  <Heart
                    className="w-5 h-5"
                    fill={followingIds.has(featuredUser.uid) ? 'currentColor' : 'currentColor'}
                  />
                </button>
              </div>
            </div>

            {/* Bottom 3 Action Buttons: Skip | Save | Connect/Message (Matching Screen 2) */}
            <div className="flex items-center justify-center gap-5">
              <button
                type="button"
                onClick={() => handleSkipUser(featuredUser.uid)}
                aria-label="Skip person"
                title="Skip"
                className="w-14 h-14 rounded-full bg-[var(--hover-background)] border border-[var(--border-color)] text-white hover:bg-[var(--active-surface)] flex items-center justify-center transition-transform active:scale-95 shadow-lg"
              >
                <X className="w-6 h-6" />
              </button>

              <button
                type="button"
                onClick={() => handleToggleSaveProfile(featuredUser.uid)}
                aria-label={
                  savedProfileIds.includes(featuredUser.uid) ? 'Remove saved profile' : 'Save profile'
                }
                title={savedProfileIds.includes(featuredUser.uid) ? 'Saved' : 'Save'}
                className={`w-14 h-14 rounded-full border flex items-center justify-center transition-transform active:scale-95 shadow-lg ${
                  savedProfileIds.includes(featuredUser.uid)
                    ? 'bg-[var(--accent-tint-strong)] border-[var(--accent-primary)] text-[var(--accent-soft)]'
                    : 'bg-[var(--hover-background)] border-[var(--border-color)] text-white hover:bg-[var(--active-surface)]'
                }`}
              >
                <Bookmark
                  className="w-5 h-5"
                  fill={savedProfileIds.includes(featuredUser.uid) ? 'currentColor' : 'none'}
                />
              </button>

              <button
                type="button"
                disabled={chatPendingUid === featuredUser.uid}
                onClick={() => void handleConnectAndMessage(featuredUser)}
                aria-label={`Connect and message @${featuredUser.username}`}
                title="Connect & Message"
                className="w-16 h-16 rounded-full orbit-gradient-btn text-white flex items-center justify-center transition-transform hover:scale-105 active:scale-95 disabled:opacity-60"
              >
                {chatPendingUid === featuredUser.uid ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <UserPlus className="w-6 h-6" />
                )}
              </button>
            </div>
          </div>
        )
      )}

      {/* TAB 2: ALL REGISTERED PEOPLE GRID */}
      {tab === 'people' && (
        <section className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.75)]">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Registered People ({matchingUsers.length})
            </h2>
            {onRefreshUsers && (
              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-soft)] hover:underline disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            )}
          </div>

          {isPeopleBusy && matchingUsers.length === 0 ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
              <Loader2 className="w-4 h-4 text-[var(--accent-primary)] animate-spin" />
              <span>Loading registered people...</span>
            </div>
          ) : matchingUsers.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {term ? 'No matching people found' : 'No other registered users yet'}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {term
                  ? `No ORBIT profiles matched "${searchQuery}".`
                  : 'Real registered ORBIT members will appear here automatically.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {matchingUsers.map((u) => {
                const isFollowing = followingIds.has(u.uid);
                const pending = followPendingUid === u.uid;
                const chatting = chatPendingUid === u.uid;
                const isOnline = presenceMap[u.uid] === true;
                return (
                  <div
                    key={u.uid}
                    className="p-3.5 rounded-2xl border border-[var(--border-color)] bg-[#191923] flex items-start justify-between gap-2.5 hover:border-[var(--accent-border)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(u.uid)}
                      className="flex items-start gap-3 min-w-0 text-left flex-1"
                    >
                      <div className="relative shrink-0">
                        <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="md" orbitRing={false} />
                        {isOnline && (
                          <span
                            title="Online now"
                            className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#191923]"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate hover:text-[var(--accent-soft)]">
                            {u.displayName}
                          </p>
                          {u.isPrivate && (
                            <Lock className="w-3 h-3 text-[var(--text-secondary)] shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] truncate">@{u.username}</p>
                        {u.bio ? (
                          <p className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                            {u.bio}
                          </p>
                        ) : u.interests.length > 0 ? (
                          <p className="mt-1 text-[11px] text-[#FF8FB8]/80 truncate">
                            {u.interests.slice(0, 3).join(' · ')}
                          </p>
                        ) : null}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={chatting}
                        title={`Message @${u.username}`}
                        onClick={() => void handleConnectAndMessage(u)}
                        className="w-9 h-9 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--accent-tint)] text-[var(--text-secondary)] hover:text-[var(--accent-soft)] flex items-center justify-center transition-colors disabled:opacity-60"
                      >
                        {chatting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <MessageCircle className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => void handleToggleFollow(u.uid, isFollowing)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors disabled:opacity-60 ${
                          isFollowing
                            ? 'border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-white/5 inline-flex items-center gap-1'
                            : 'orbit-gradient-btn text-white inline-flex items-center gap-1'
                        }`}
                      >
                        {isFollowing ? (
                          <UserCheck className="w-3.5 h-3.5" />
                        ) : (
                          <UserPlus className="w-3.5 h-3.5" />
                        )}
                        {isFollowing ? 'Following' : 'Connect'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3 & 4: TRENDING & PUBLIC DISCUSSIONS */}
      {(tab === 'trending' || tab === 'discussions') && (
        <div className="space-y-4">
          {communities.length > 0 && (
            <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Active Communities
                </h2>
              </div>
              <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {communities.slice(0, 8).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onOpenCommunity(c.id)}
                    className="px-3.5 py-2 rounded-2xl bg-[var(--bg-card-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-left shrink-0 transition-colors"
                  >
                    <p className="text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap">{c.name}</p>
                    <p className="text-[11px] text-[var(--accent-soft)] tabular-nums inline-flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {c.membersCount}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {displayedDiscussions.length === 0 ? (
            <EmptyState
              title="No public discussions yet"
              description="Share a thought, feeling, or question to start the first public conversation on ORBIT."
              action={
                <button
                  type="button"
                  onClick={() => {
                    if (isGuest) {
                      onRequireAuth?.('start a public discussion');
                      return;
                    }
                    setShowComposer(true);
                  }}
                  className="px-4 py-2.5 rounded-2xl orbit-gradient-btn text-white text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  Start Discussion
                </button>
              }
            />
          ) : (
            <section className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-display text-sm font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  {tab === 'trending' && <Flame className="w-4 h-4 text-[var(--accent-primary)]" />}
                  <span>
                    {tab === 'trending' ? 'Trending Discussions' : 'Public Conversations'}
                  </span>
                </h2>
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {displayedDiscussions.length}{' '}
                  {displayedDiscussions.length === 1 ? 'post' : 'posts'}
                </span>
              </div>
              {displayedDiscussions.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={currentUser}
                  isBookmarked={bookmarkedPostIds.has(post.id)}
                  isGuest={isGuest}
                  onRequireAuth={onRequireAuth}
                  onOpenProfile={onOpenProfile}
                  onOpenCommunity={onOpenCommunity}
                  onSearchTag={(t) => setSearchQuery(`#${t}`)}
                  onReportPost={onReportPost}
                />
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
