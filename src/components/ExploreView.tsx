import React from 'react';
import { AlertCircle, Hash, Loader2, Lock, RefreshCw, Search, UserPlus, Users } from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import {
  deduplicateUsers,
  followUser,
  searchRegisteredUsers,
  unfollowUser,
} from '../lib/orbitApi';
import { formatReadableError } from '../lib/validation';
import type { Community, Post, UserPublic } from '../types/orbit';
import { EmptyState, OrbitAvatar } from './OrbitBrand';
import { PostCard } from './PostCard';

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
  initialQuery?: string;
  onRefreshUsers?: () => Promise<void>;
  onOpenProfile: (uid: string) => void;
  onOpenCommunity: (communityId: string) => void;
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
  initialQuery = '',
  onRefreshUsers,
  onOpenProfile,
  onOpenCommunity,
  onReportPost,
}: ExploreViewProps) {
  const [searchQuery, setSearchQuery] = React.useState(initialQuery);
  const [tab, setTab] = React.useState<'all' | 'people' | 'media' | 'discussions' | 'circles'>('all');
  const [backendSearchUsers, setBackendSearchUsers] = React.useState<UserPublic[] | null>(null);
  const [searchingUsers, setSearchingUsers] = React.useState(false);
  const [searchUsersError, setSearchUsersError] = React.useState('');
  const [refreshing, setRefreshing] = React.useState(false);
  const [followPendingUid, setFollowPendingUid] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (initialQuery) setSearchQuery(initialQuery);
  }, [initialQuery]);

  const term = searchQuery.trim().toLowerCase().replace(/^#/, '').replace(/^@/, '');

  // Query real Firestore backend when searching so users outside the initial snapshot window are found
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

  const matchingUsers = React.useMemo(() => {
    const sourceUsers =
      term && backendSearchUsers !== null
        ? deduplicateUsers([...backendSearchUsers, ...allUsers])
        : deduplicateUsers(allUsers);

    const eligible = sourceUsers.filter(
      (u) => u.uid !== currentUser.uid && !blockedUserIds.has(u.uid)
    );

    if (!term) return eligible;
    return eligible.filter(
      (u) =>
        u.username.toLowerCase().includes(term) ||
        u.displayName.toLowerCase().includes(term) ||
        (u.bio || '').toLowerCase().includes(term) ||
        (u.location || '').toLowerCase().includes(term) ||
        (u.interests || []).some((i) => i.toLowerCase().includes(term))
    );
  }, [allUsers, backendSearchUsers, blockedUserIds, currentUser.uid, term]);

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

  const mediaPosts = React.useMemo(
    () => matchingPosts.filter((p) => p.mediaUrl && p.mediaType !== 'none'),
    [matchingPosts]
  );

  const matchingCommunities = React.useMemo(() => {
    if (!term) return communities;
    return communities.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        c.description.toLowerCase().includes(term) ||
        c.category.toLowerCase().includes(term)
    );
  }, [communities, term]);

  // Real hashtags aggregated strictly from actual posts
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

  const activeUsersError = searchUsersError || usersError;
  const isPeopleBusy = usersLoading || searchingUsers || refreshing;
  const nothingFound =
    !isPeopleBusy &&
    !activeUsersError &&
    matchingUsers.length === 0 &&
    matchingPosts.length === 0 &&
    matchingCommunities.length === 0;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#EDE1E3] rounded-2xl p-5 sm:p-6 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
        <h1 className="font-display text-xl font-bold text-[#1B1718]">Explore ORBIT</h1>
        <p className="text-xs text-[#6E6265] mt-0.5">
          Search registered people, hashtags, discussions, and Gravity Circles.
        </p>

        <div className="mt-4 relative">
          <Search className="w-4 h-4 text-[#6E6265] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search @username, name, bio, #hashtag, or Gravity Circle..."
            className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#EDE1E3] bg-[#FDF5F6] text-sm text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none"
          />
          {searchingUsers && (
            <Loader2
              className="w-4 h-4 text-[#D85465] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2"
              aria-label="Searching users"
            />
          )}
        </div>

        <div className="mt-4 flex items-center gap-1 p-1 bg-[#FDF5F6] border border-[#EDE1E3] rounded-xl overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'people', label: 'Add People' },
              { id: 'media', label: 'Media' },
              { id: 'discussions', label: 'Discussions' },
              { id: 'circles', label: 'Gravity Circles' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                tab === item.id
                  ? 'bg-white text-[#1B1718] shadow-xs'
                  : 'text-[#6E6265] hover:text-[#1B1718]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {trendingTags.length > 0 && (
          <div className="mt-4 pt-4 border-t border-[#EDE1E3] flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#6E6265] inline-flex items-center gap-1">
              <Hash className="w-3.5 h-3.5" />
              Active topics:
            </span>
            {trendingTags.map(([tag, count]) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSearchQuery(`#${tag}`)}
                className="px-2.5 py-1 rounded-lg bg-[#FDF5F6] hover:bg-[#FCEAEA] text-xs font-medium text-[#C44556] transition-colors"
              >
                #{tag} <span className="text-[#6E6265] tabular-nums">· {count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {nothingFound ? (
        <EmptyState
          title={term ? 'No matching results found' : 'Discover people and communities'}
          description={
            term
              ? `No users, posts, or Gravity Circles matched "${searchQuery}".`
              : 'As people register, publish posts, and start Gravity Circles, real discoveries will appear here.'
          }
          illustration="feed"
        />
      ) : (
        <div className="space-y-6">
          {/* Add People */}
          {(tab === 'all' || tab === 'people') && (
            <section className="bg-white border border-[#EDE1E3] rounded-2xl p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
              <div className="flex items-center justify-between gap-3 mb-3">
                <h2 className="font-display text-sm font-bold text-[#1B1718]">
                  Add People ({matchingUsers.length})
                </h2>
                {onRefreshUsers && (
                  <button
                    type="button"
                    onClick={() => void handleManualRefresh()}
                    disabled={refreshing}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C44556] hover:underline disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                )}
              </div>

              {activeUsersError ? (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-red-700">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{activeUsersError}</span>
                  </div>
                  {onRefreshUsers && (
                    <button
                      type="button"
                      onClick={() => void handleManualRefresh()}
                      className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-medium text-red-700 hover:bg-red-100 shrink-0"
                    >
                      Retry
                    </button>
                  )}
                </div>
              ) : isPeopleBusy && matchingUsers.length === 0 ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#6E6265]">
                  <Loader2 className="w-4 h-4 text-[#D85465] animate-spin" />
                  <span>Loading registered people...</span>
                </div>
              ) : matchingUsers.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-sm font-medium text-[#1B1718]">
                    {term ? 'No matching people found' : 'No other registered users yet'}
                  </p>
                  <p className="mt-1 text-xs text-[#6E6265]">
                    {term
                      ? `No ORBIT profiles matched "${searchQuery}".`
                      : 'When other people join ORBIT, they will appear here automatically.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(tab === 'all' ? matchingUsers.slice(0, 6) : matchingUsers).map((u) => {
                    const isFollowing = followingIds.has(u.uid);
                    const pending = followPendingUid === u.uid;
                    return (
                      <div
                        key={u.uid}
                        className="p-3.5 rounded-xl border border-[#EDE1E3] flex items-start justify-between gap-3 hover:border-[#D85465]/40 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProfile(u.uid)}
                          className="flex items-start gap-3 min-w-0 text-left flex-1"
                        >
                          <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="md" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm font-semibold text-[#1B1718] truncate hover:text-[#C24253]">
                                {u.displayName}
                              </p>
                              {u.isPrivate && (
                                <Lock className="w-3 h-3 text-[#6E6265] shrink-0" aria-label="Private account" />
                              )}
                            </div>
                            <p className="text-xs text-[#6E6265] truncate">@{u.username}</p>
                            {u.bio ? (
                              <p className="mt-1 text-xs text-[#6E6265] line-clamp-2 leading-relaxed">
                                {u.bio}
                              </p>
                            ) : u.interests.length > 0 ? (
                              <p className="mt-1 text-[11px] text-[#6E6265] truncate">
                                {u.interests.slice(0, 3).join(' · ')}
                              </p>
                            ) : null}
                          </div>
                        </button>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => void handleToggleFollow(u.uid, isFollowing)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-colors disabled:opacity-60 ${
                            isFollowing
                              ? 'border border-[#EDE1E3] text-[#1B1718] hover:bg-[#FDF5F6]'
                              : 'bg-[#D85465] text-white hover:bg-[#C24253] inline-flex items-center gap-1'
                          }`}
                        >
                          {!isFollowing && <UserPlus className="w-3.5 h-3.5" />}
                          {isFollowing ? 'Following' : 'Follow'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Gravity Circles */}
          {(tab === 'all' || tab === 'circles') && matchingCommunities.length > 0 && (
            <section className="bg-white border border-[#EDE1E3] rounded-2xl p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
              <h2 className="font-display text-sm font-bold text-[#1B1718] mb-3">
                Gravity Circles ({matchingCommunities.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(tab === 'all' ? matchingCommunities.slice(0, 4) : matchingCommunities).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onOpenCommunity(c.id)}
                    className="p-3.5 rounded-xl border border-[#EDE1E3] hover:border-[#D85465]/40 text-left transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-[#1B1718] truncate">
                        {c.name}
                      </span>
                      {c.isPrivate && <Lock className="w-3.5 h-3.5 text-[#6E6265]" />}
                    </div>
                    <p className="mt-1 text-xs text-[#6E6265] line-clamp-2">{c.description}</p>
                    <p className="mt-2 text-[11px] text-[#C44556] font-medium inline-flex items-center gap-1 tabular-nums">
                      <Users className="w-3 h-3" />
                      {c.membersCount} {c.membersCount === 1 ? 'member' : 'members'} · {c.category}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Media Discovery Grid */}
          {(tab === 'all' || tab === 'media') && mediaPosts.length > 0 && (
            <section className="bg-white border border-[#EDE1E3] rounded-2xl p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
              <h2 className="font-display text-sm font-bold text-[#1B1718] mb-3">
                Media discovery ({mediaPosts.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {(tab === 'all' ? mediaPosts.slice(0, 6) : mediaPosts).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onOpenProfile(p.authorId)}
                    className="group relative aspect-square rounded-xl overflow-hidden border border-[#EDE1E3] bg-[#FDF5F6]"
                  >
                    {p.mediaType === 'video' ? (
                      <video src={p.mediaUrl} className="w-full h-full object-cover" />
                    ) : (
                      <img
                        src={p.mediaUrl}
                        alt={p.content || 'Media post'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/75 via-black/30 to-transparent text-left">
                      <p className="text-[11px] font-medium text-white truncate">@{p.authorUsername}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Discussions */}
          {(tab === 'all' || tab === 'discussions') && matchingPosts.length > 0 && (
            <section className="space-y-4">
              {matchingPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={currentUser}
                  isBookmarked={bookmarkedPostIds.has(post.id)}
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
