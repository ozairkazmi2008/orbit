import React from 'react';
import { Compass, Heart, MessageCircle, Orbit, Users } from 'lucide-react';
import { fetchUserFollowersAndFollowing } from '../lib/orbitApi';
import { formatRelativeTime } from '../lib/validation';
import type { Community, Post, UserPublic } from '../types/orbit';
import { EmptyState, OrbitAvatar } from './OrbitBrand';

interface MyOrbitViewProps {
  centerUser: UserPublic;
  currentUser: UserPublic;
  communities: Community[];
  joinedCommunityIds: Set<string>;
  posts: Post[];
  onOpenProfile: (uid: string) => void;
  onOpenCommunity: (communityId: string) => void;
  onExploreTopic: (topic: string) => void;
  onGoExplore: () => void;
}

export function MyOrbitView({
  centerUser,
  currentUser,
  communities,
  joinedCommunityIds,
  posts,
  onOpenProfile,
  onOpenCommunity,
  onExploreTopic,
  onGoExplore,
}: MyOrbitViewProps) {
  const [followers, setFollowers] = React.useState<UserPublic[]>([]);
  const [following, setFollowing] = React.useState<UserPublic[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [activeFilter, setActiveFilter] = React.useState<'all' | 'people' | 'circles' | 'interests'>('all');

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchUserFollowersAndFollowing(centerUser.uid)
      .then((res) => {
        if (!active) return;
        setFollowers(res.followers);
        setFollowing(res.following);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [centerUser.uid]);

  const joinedCircles = React.useMemo(
    () =>
      centerUser.uid === currentUser.uid
        ? communities.filter((c) => joinedCommunityIds.has(c.id))
        : [],
    [communities, joinedCommunityIds, centerUser.uid, currentUser.uid]
  );

  // Deduplicate people in orbit (mark relationship)
  const peopleNodes = React.useMemo(() => {
    const followerSet = new Set(followers.map((f) => f.uid));
    const followingSet = new Set(following.map((f) => f.uid));
    const map = new Map<string, { user: UserPublic; relation: string }>();
    for (const u of following) {
      map.set(u.uid, {
        user: u,
        relation: followerSet.has(u.uid) ? 'Mutual' : 'Following',
      });
    }
    for (const u of followers) {
      if (!map.has(u.uid)) {
        map.set(u.uid, {
          user: u,
          relation: followingSet.has(u.uid) ? 'Mutual' : 'Follower',
        });
      }
    }
    return Array.from(map.values());
  }, [followers, following]);

  const totalConnections =
    peopleNodes.length + joinedCircles.length + centerUser.interests.length;

  // Orbit Pulse: genuine activity from followed users & joined circles
  const pulsePosts = React.useMemo(() => {
    const followingIds = new Set(following.map((f) => f.uid));
    return posts
      .filter(
        (p) =>
          p.authorId !== centerUser.uid &&
          (followingIds.has(p.authorId) ||
            (p.communityId && joinedCommunityIds.has(p.communityId)))
      )
      .slice(0, 8);
  }, [posts, following, joinedCommunityIds, centerUser.uid]);

  // Compute polar coordinates for visual Orbit Map
  const visiblePeople = activeFilter === 'all' || activeFilter === 'people' ? peopleNodes.slice(0, 8) : [];
  const visibleCircles = activeFilter === 'all' || activeFilter === 'circles' ? joinedCircles.slice(0, 6) : [];
  const visibleInterests = activeFilter === 'all' || activeFilter === 'interests' ? centerUser.interests.slice(0, 8) : [];

  return (
    <div className="space-y-6">
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
              {centerUser.uid === currentUser.uid ? 'My Orbit' : `${centerUser.displayName}'s Orbit`}
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Real connections, Communities, and interests revolving around @{centerUser.username}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[var(--input-background)] border border-[var(--border-color)] rounded-xl overflow-x-auto">
            {(['all', 'people', 'circles', 'interests'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  activeFilter === tab
                    ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-[var(--text-secondary)]">Mapping your Orbit...</div>
        ) : totalConnections === 0 ? (
          <EmptyState
            title="Your universe is waiting."
            description="Connect with people, join Communities, or add interests to build your Orbit."
            illustration="orbit"
            action={
              <button
                type="button"
                onClick={onGoExplore}
                className="px-4 py-2 rounded-xl orbit-gradient-btn text-white text-sm font-medium inline-flex items-center gap-2 transition-all"
              >
                <Compass className="w-4 h-4" />
                Discover ORBIT
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-center">
            {/* Interactive Orbital Map */}
            <div className="xl:col-span-7 relative w-full aspect-square max-w-[480px] mx-auto bg-[#0C0C12] rounded-2xl border border-[var(--border-color)] overflow-hidden flex items-center justify-center">
              {/* Concentric Orbit Rings */}
              <svg
                viewBox="0 0 400 400"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                <circle cx="200" cy="200" r="76" stroke="var(--accent-primary)" strokeOpacity="0.32" strokeWidth="1" fill="none" />
                <circle cx="200" cy="200" r="128" stroke="var(--accent-primary)" strokeOpacity="0.2" strokeWidth="1" strokeDasharray="4 4" fill="none" />
                <circle cx="200" cy="200" r="174" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="1.2" fill="none" />
              </svg>

              {/* Center User Node */}
              <button
                type="button"
                onClick={() => onOpenProfile(centerUser.uid)}
                className="relative z-20 flex flex-col items-center group"
              >
                <OrbitAvatar src={centerUser.avatarUrl} name={centerUser.displayName} size="lg" />
                <span className="mt-1.5 px-2.5 py-0.5 rounded-lg bg-[var(--input-background)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-soft)]">
                  @{centerUser.username}
                </span>
              </button>

              {/* Inner Ring: People */}
              {visiblePeople.map((node, idx) => {
                const angle = (idx / Math.max(1, visiblePeople.length)) * Math.PI * 2 - Math.PI / 2;
                const radiusPct = 20;
                const left = 50 + Math.cos(angle) * radiusPct;
                const top = 50 + Math.sin(angle) * radiusPct;
                return (
                  <button
                    key={node.user.uid}
                    type="button"
                    onClick={() => onOpenProfile(node.user.uid)}
                    style={{ left: `${left}%`, top: `${top}%` }}
                    title={`${node.user.displayName} (@${node.user.username}) · ${node.relation}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center group"
                  >
                    <OrbitAvatar src={node.user.avatarUrl} name={node.user.displayName} size="sm" />
                    <span className="mt-1 px-1.5 py-0.5 rounded-md bg-[var(--input-background)]/95 border border-[var(--border-strong)] text-[10px] font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-soft)] max-w-[80px] truncate">
                      {node.user.displayName.split(' ')[0]}
                    </span>
                  </button>
                );
              })}

              {/* Middle Ring: Communities */}
              {visibleCircles.map((circle, idx) => {
                const angle = (idx / Math.max(1, visibleCircles.length)) * Math.PI * 2 + 0.35;
                const radiusPct = 33;
                const left = 50 + Math.cos(angle) * radiusPct;
                const top = 50 + Math.sin(angle) * radiusPct;
                return (
                  <button
                    key={circle.id}
                    type="button"
                    onClick={() => onOpenCommunity(circle.id)}
                    style={{ left: `${left}%`, top: `${top}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-10 px-2.5 py-1 rounded-xl bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[11px] font-medium text-[var(--accent-soft)] hover:bg-[var(--accent-primary)] hover:text-[var(--button-primary-text)] transition-colors max-w-[116px] truncate"
                  >
                    {circle.name}
                  </button>
                );
              })}

              {/* Outer Ring: Interests */}
              {visibleInterests.map((topic, idx) => {
                const angle = (idx / Math.max(1, visibleInterests.length)) * Math.PI * 2 + 0.7;
                const radiusPct = 44;
                const left = 50 + Math.cos(angle) * radiusPct;
                const top = 50 + Math.sin(angle) * radiusPct;
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => onExploreTopic(topic)}
                    style={{ left: `${left}%`, top: `${top}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-10 px-2 py-0.5 rounded-lg bg-[var(--input-background)] border border-[var(--border-strong)] text-[10px] font-medium text-[var(--text-body)] hover:text-[var(--accent-soft)] hover:border-[var(--accent-primary)] transition-colors max-w-[100px] truncate"
                  >
                    {topic}
                  </button>
                );
              })}
            </div>

            {/* Right Structured Breakdown */}
            <div className="xl:col-span-5 space-y-5">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-[var(--input-background)] border border-[var(--border-color)]">
                  <p className="font-display text-lg font-bold text-[var(--text-primary)] tabular-nums">
                    {followers.length}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">Followers</p>
                </div>
                <div className="p-3 rounded-xl bg-[var(--input-background)] border border-[var(--border-color)]">
                  <p className="font-display text-lg font-bold text-[var(--text-primary)] tabular-nums">
                    {following.length}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">Following</p>
                </div>
                <div className="p-3 rounded-xl bg-[var(--input-background)] border border-[var(--border-color)]">
                  <p className="font-display text-lg font-bold text-[var(--text-primary)] tabular-nums">
                    {joinedCircles.length}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">Communities</p>
                </div>
              </div>

              {peopleNodes.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-2">People in this Orbit</h3>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {peopleNodes.map(({ user, relation }) => (
                      <button
                        key={user.uid}
                        type="button"
                        onClick={() => onOpenProfile(user.uid)}
                        className="w-full flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-[var(--bg-card-elevated)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <OrbitAvatar src={user.avatarUrl} name={user.displayName} size="xs" orbitRing={false} />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{user.displayName}</p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">@{user.username}</p>
                          </div>
                        </div>
                        <span className="text-[11px] text-[var(--accent-soft)] font-medium shrink-0">{relation}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {joinedCircles.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-2">Communities</h3>
                  <div className="flex flex-wrap gap-2">
                    {joinedCircles.map((circle) => (
                      <button
                        key={circle.id}
                        type="button"
                        onClick={() => onOpenCommunity(circle.id)}
                        className="px-3 py-1.5 rounded-xl bg-[var(--accent-tint)] text-xs font-medium text-[var(--accent-soft)] hover:bg-[var(--accent-primary)] hover:text-[var(--button-primary-text)] transition-colors inline-flex items-center gap-1.5"
                      >
                        <Users className="w-3.5 h-3.5" />
                        {circle.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Orbit Pulse: Genuine Recent Activity */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <Orbit className="w-4 h-4 text-[var(--accent-soft)]" />
          <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Orbit Pulse</h2>
        </div>
        {pulsePosts.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            No recent updates from your connections or Communities yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {pulsePosts.map((post) => (
              <div key={post.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <button type="button" onClick={() => onOpenProfile(post.authorId)}>
                    <OrbitAvatar src={post.authorAvatar} name={post.authorName} size="sm" orbitRing={false} />
                  </button>
                  <div className="min-w-0">
                    <p className="text-xs text-[var(--text-primary)]">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(post.authorId)}
                        className="font-semibold hover:text-[var(--accent-soft)]"
                      >
                        {post.authorName}
                      </button>{' '}
                      <span className="text-[var(--text-secondary)]">
                        {post.communityName ? `shared in ${post.communityName}` : 'published a post'}
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        {' · '}
                        {formatRelativeTime(post.createdAt ? post.createdAt.toDate() : null)}
                      </span>
                    </p>
                    {post.content && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-2">{post.content}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)] shrink-0 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Heart className="w-3.5 h-3.5" />
                    {post.likesCount}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle className="w-3.5 h-3.5" />
                    {post.commentsCount}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
