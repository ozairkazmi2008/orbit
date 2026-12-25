import React from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  Code2,
  Gamepad2,
  GraduationCap,
  HeartHandshake,
  Loader2,
  Lock,
  MessageCircle,
  Music,
  Palette,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  approveMemberRequest,
  createCommunity,
  getUserPublic,
  joinOrRequestCommunity,
  leaveCommunity,
  rejectMemberRequest,
} from '../lib/orbitApi';
import { uploadOrbitMedia } from '../lib/media';
import { COMMUNITY_CATEGORIES, resolveMediaUrl, VALIDATION_LIMITS } from '../lib/validation';
import type { Community, CommunityMember, Post, UserPublic } from '../types/orbit';
import { EmptyState, OrbitAvatar } from './OrbitBrand';
import { PostCard } from './PostCard';
import { PostComposer } from './PostComposer';

interface GravityCirclesViewProps {
  currentUser: UserPublic;
  communities: Community[];
  joinedCommunityIds?: Set<string>;
  selectedCommunityId: string | null;
  onSelectCommunity: (id: string | null) => void;
  bookmarkedPostIds: Set<string>;
  isGuest?: boolean;
  onRequireAuth?: (action: string) => void;
  onOpenProfile: (uid: string) => void;
  onReportPost: (post: Post) => void;
  onSearchTag: (tag: string) => void;
}

function getCategoryVisualStyle(category: string): {
  gradient: string;
  glow: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  const lower = category.toLowerCase();
  if (lower.includes('tech')) {
    return {
      gradient: 'from-[#1B1F3B] via-[#18162C] to-[#0E0E14]',
      glow: 'bg-[#FF4D94]/25',
      Icon: Code2,
    };
  }
  if (lower.includes('gam')) {
    return {
      gradient: 'from-[#2A1635] via-[#1D132B] to-[#0E0E14]',
      glow: 'bg-[var(--accent-tint-strong)]',
      Icon: Gamepad2,
    };
  }
  if (lower.includes('student')) {
    return {
      gradient: 'from-[#142334] via-[#151828] to-[#0E0E14]',
      glow: 'bg-[#FF7EB6]/25',
      Icon: GraduationCap,
    };
  }
  if (lower.includes('music')) {
    return {
      gradient: 'from-[#341428] via-[#1E1222] to-[#0E0E14]',
      glow: 'bg-[#EC2678]/30',
      Icon: Music,
    };
  }
  if (lower.includes('everyday') || lower.includes('conversation')) {
    return {
      gradient: 'from-[#2D1B22] via-[#1B151B] to-[#0E0E14]',
      glow: 'bg-[#FF6AA8]/25',
      Icon: MessageCircle,
    };
  }
  if (lower.includes('life') || lower.includes('experience') || lower.includes('wellness')) {
    return {
      gradient: 'from-[#162922] via-[#131C1B] to-[#0E0E14]',
      glow: 'bg-emerald-400/20',
      Icon: HeartHandshake,
    };
  }
  if (lower.includes('book') || lower.includes('writing')) {
    return {
      gradient: 'from-[#271F17] via-[#1A1618] to-[#0E0E14]',
      glow: 'bg-amber-400/20',
      Icon: BookOpen,
    };
  }
  if (lower.includes('creative') || lower.includes('design')) {
    return {
      gradient: 'from-[#2F1528] via-[#1B1320] to-[#0E0E14]',
      glow: 'bg-[#FF559F]/25',
      Icon: Palette,
    };
  }
  return {
    gradient: 'from-[#251524] via-[#16141E] to-[#0E0E14]',
    glow: 'bg-[var(--accent-tint-strong)]',
    Icon: Sparkles,
  };
}

export function GravityCirclesView({
  currentUser,
  communities,
  joinedCommunityIds = new Set<string>(),
  selectedCommunityId,
  onSelectCommunity,
  bookmarkedPostIds,
  isGuest = false,
  onRequireAuth,
  onOpenProfile,
  onReportPost,
  onSearchTag,
}: GravityCirclesViewProps) {
  const [searchTerm, setSearchTerm] = React.useState('');
  const [showSearch, setShowSearch] = React.useState(false);
  const [categoryFilter, setCategoryFilter] = React.useState<string>('All');
  const [membershipFilter, setMembershipFilter] = React.useState<'all' | 'joined'>('all');
  const [joiningId, setJoiningId] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);

  // Create community form
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [category, setCategory] = React.useState<string>(COMMUNITY_CATEGORIES[0]);
  const [rules, setRules] = React.useState('');
  const [coverUrl, setCoverUrl] = React.useState('');
  const [isPrivate, setIsPrivate] = React.useState(false);
  const [uploadingCover, setUploadingCover] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  // Selected community live details
  const selectedCommunity = communities.find((c) => c.id === selectedCommunityId) || null;
  const [members, setMembers] = React.useState<CommunityMember[]>([]);
  const [memberUsers, setMemberUsers] = React.useState<Record<string, UserPublic>>({});
  const [circlePosts, setCirclePosts] = React.useState<Post[]>([]);
  const [loadingCircle, setLoadingCircle] = React.useState(false);

  React.useEffect(() => {
    if (!selectedCommunityId) return;
    setLoadingCircle(true);
    const unsubMembers = onSnapshot(
      query(collection(db, 'communities', selectedCommunityId, 'members'), limit(100)),
      async (snap) => {
        const list = snap.docs.map((d) => d.data() as CommunityMember);
        setMembers(list);
        const userEntries = await Promise.all(
          list.map(async (m) => {
            try {
              const u = await getUserPublic(m.userId);
              return [m.userId, u] as const;
            } catch {
              return [m.userId, null] as const;
            }
          })
        );
        const map: Record<string, UserPublic> = {};
        for (const [uid, u] of userEntries) {
          if (u) map[uid] = u;
        }
        setMemberUsers(map);
        setLoadingCircle(false);
      },
      () => {
        setMembers([]);
        setMemberUsers({});
        setLoadingCircle(false);
      }
    );

    const unsubPosts = onSnapshot(
      query(
        collection(db, 'posts'),
        where('communityId', '==', selectedCommunityId),
        limit(50)
      ),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Post);
        list.sort((a, b) => {
          const ta = a.createdAt ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });
        setCirclePosts(list);
      },
      () => {
        setCirclePosts([]);
      }
    );

    return () => {
      unsubMembers();
      unsubPosts();
    };
  }, [selectedCommunityId]);

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    setError('');
    try {
      const res = await uploadOrbitMedia(file);
      if (res.mediaType !== 'image') throw new Error('Please upload an image for the community cover.');
      setCoverUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cover upload failed.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleCreateCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const newId = await createCommunity({
        owner: currentUser,
        name,
        description,
        category,
        rules,
        coverUrl,
        isPrivate,
      });
      setCreating(false);
      setName('');
      setDescription('');
      setRules('');
      setCoverUrl('');
      setIsPrivate(false);
      onSelectCommunity(newId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create community.');
    } finally {
      setSaving(false);
    }
  };

  const filteredCommunities = communities.filter((c) => {
    const matchesJoined = membershipFilter === 'all' || joinedCommunityIds.has(c.id);
    const matchesCat = categoryFilter === 'All' || c.category === categoryFilter;
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !term ||
      c.name.toLowerCase().includes(term) ||
      c.description.toLowerCase().includes(term) ||
      c.category.toLowerCase().includes(term);
    return matchesJoined && matchesCat && matchesSearch;
  });

  const handleQuickJoinToggle = async (e: React.MouseEvent, circle: Community) => {
    e.stopPropagation();
    if (isGuest) {
      onRequireAuth?.('join a community');
      return;
    }
    if (circle.ownerId === currentUser.uid) {
      onSelectCommunity(circle.id);
      return;
    }
    setJoiningId(circle.id);
    try {
      const isJoined = joinedCommunityIds.has(circle.id);
      if (isJoined) {
        await leaveCommunity(circle, currentUser.uid, true);
      } else {
        await joinOrRequestCommunity(circle, currentUser);
      }
    } finally {
      setJoiningId(null);
    }
  };

  // SELECTED COMMUNITY DISCUSSION VIEW
  if (selectedCommunity) {
    const myMembership = members.find((m) => m.userId === currentUser.uid) || null;
    const isOwner = selectedCommunity.ownerId === currentUser.uid;
    const isActiveMember = myMembership?.status === 'active';
    const isPending = myMembership?.status === 'pending';
    const activeMembers = members.filter((m) => m.status === 'active');
    const pendingRequests = members.filter((m) => m.status === 'pending');
    const visual = getCategoryVisualStyle(selectedCommunity.category);
    const CatIcon = visual.Icon;

    return (
      <div className="orbit-fade-up space-y-6">
        <button
          type="button"
          onClick={() => onSelectCommunity(null)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-soft)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          All Communities
        </button>

        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl overflow-hidden shadow-[0_16px_40px_-18px_rgba(0,0,0,0.75)]">
          <div className={`h-44 bg-gradient-to-br ${visual.gradient} relative`}>
            {selectedCommunity.coverUrl ? (
              <img
                src={resolveMediaUrl(selectedCommunity.coverUrl)}
                alt={selectedCommunity.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center relative overflow-hidden">
                <div className={`w-40 h-40 rounded-full blur-3xl ${visual.glow}`} />
                <CatIcon className="w-12 h-12 text-[#FF8FB8]/75 relative z-10" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-card)] via-transparent to-transparent" />
          </div>

          <div className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                    {selectedCommunity.name}
                  </h1>
                  {selectedCommunity.isPrivate && (
                    <Lock className="w-4 h-4 text-[var(--text-secondary)]" aria-label="Private community" />
                  )}
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                  {selectedCommunity.category} · {selectedCommunity.membersCount}{' '}
                  {selectedCommunity.membersCount === 1 ? 'member' : 'members'} ·{' '}
                  {selectedCommunity.postsCount} {selectedCommunity.postsCount === 1 ? 'post' : 'posts'}
                </p>
              </div>

              {!isOwner && (
                <div>
                  {isActiveMember ? (
                    <button
                      type="button"
                      onClick={() => void leaveCommunity(selectedCommunity, currentUser.uid, true)}
                      className="px-4 py-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card-elevated)] text-xs font-semibold text-white hover:bg-red-500/15 hover:text-red-300 hover:border-red-500/30 transition-colors"
                    >
                      Leave community
                    </button>
                  ) : isPending ? (
                    <button
                      type="button"
                      onClick={() => void leaveCommunity(selectedCommunity, currentUser.uid, false)}
                      className="px-4 py-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card-elevated)] text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Request pending · Cancel
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (isGuest) {
                          onRequireAuth?.('join a community');
                          return;
                        }
                        void joinOrRequestCommunity(selectedCommunity, currentUser);
                      }}
                      className="px-4 py-2 rounded-2xl orbit-gradient-btn text-white text-xs font-semibold transition-transform active:scale-95"
                    >
                      {selectedCommunity.isPrivate ? 'Request to join' : 'Join'}
                    </button>
                  )}
                </div>
              )}
            </div>

            <p className="mt-4 text-sm text-white/90 leading-relaxed">
              {selectedCommunity.description}
            </p>

            {selectedCommunity.rules && (
              <div className="mt-5 pt-4 border-t border-[var(--border-color)]">
                <h2 className="text-xs font-semibold text-[var(--text-primary)] mb-1.5">Community guidelines</h2>
                <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                  {selectedCommunity.rules}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Owner Membership Request Queue */}
        {isOwner && pendingRequests.length > 0 && (
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5">
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)] mb-3">
              Pending membership requests ({pendingRequests.length})
            </h2>
            <div className="space-y-2.5">
              {pendingRequests.map((req) => {
                const u = memberUsers[req.userId];
                return (
                  <div
                    key={req.userId}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--bg-card-elevated)]"
                  >
                    <div className="flex items-center gap-2.5">
                      <OrbitAvatar src={u?.avatarUrl} name={u?.displayName || ''} size="sm" orbitRing={false} />
                      <div>
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {u?.displayName || 'Member'}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">@{u?.username || req.userId}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void approveMemberRequest(selectedCommunity, currentUser, req.userId)
                        }
                        className="px-3 py-1.5 rounded-xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void rejectMemberRequest(selectedCommunity.id, req.userId)
                        }
                        className="px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Feed Column */}
          <div className="lg:col-span-8 space-y-5">
            {isActiveMember && !isGuest ? (
              <PostComposer currentUser={currentUser} community={selectedCommunity} />
            ) : (
              <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5 text-sm text-[var(--text-secondary)]">
                {selectedCommunity.isPrivate
                  ? 'Join this private community to view and publish discussions.'
                  : isGuest
                    ? 'Sign in to join this community and participate in discussions.'
                    : 'Join this community to publish thoughts and talk with members.'}
              </div>
            )}

            {selectedCommunity.isPrivate && !isActiveMember ? null : circlePosts.length === 0 ? (
              <EmptyState
                title="No discussions yet"
                description="Be the first member to start a conversation in this community."
              />
            ) : (
              circlePosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={currentUser}
                  isBookmarked={bookmarkedPostIds.has(post.id)}
                  isGuest={isGuest}
                  onRequireAuth={onRequireAuth}
                  onOpenProfile={onOpenProfile}
                  onOpenCommunity={(cid) => onSelectCommunity(cid)}
                  onSearchTag={onSearchTag}
                  onReportPost={onReportPost}
                />
              ))
            )}
          </div>

          {/* Members Column */}
          <div className="lg:col-span-4 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5">
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)] mb-3">
              Members ({activeMembers.length})
            </h2>
            {loadingCircle ? (
              <p className="text-xs text-[var(--text-secondary)]">Loading members...</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {activeMembers.map((m) => {
                  const u = memberUsers[m.userId];
                  return (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => onOpenProfile(m.userId)}
                      className="w-full flex items-center justify-between gap-2.5 p-2 rounded-2xl hover:bg-[var(--subtle-overlay)] text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OrbitAvatar src={u?.avatarUrl} name={u?.displayName || ''} size="xs" orbitRing={false} />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {u?.displayName || 'Member'}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">
                            @{u?.username || m.userId}
                          </p>
                        </div>
                      </div>
                      {m.role === 'owner' && (
                        <span className="text-[11px] font-semibold text-[var(--accent-soft)] shrink-0">Owner</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // COMMUNITIES GRID VIEW (Matching Screen 3!)
  return (
    <div className="orbit-fade-up space-y-5">
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-6 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.75)] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Communities
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Join communities, share thoughts
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSearch((s) => !s)}
              aria-label="Search communities"
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
                showSearch
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--accent-soft)]'
                  : 'border-[var(--border-color)] bg-[var(--bg-card-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  onRequireAuth?.('create a community');
                  return;
                }
                setCreating(true);
              }}
              className="min-h-[40px] px-4 py-2 rounded-full orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-transform active:scale-95"
            >
              <Plus className="w-4 h-4" />
              New
            </button>
          </div>
        </div>

        {/* Category Pills Row (Matching Reference Screen 3) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {(['All', ...COMMUNITY_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${
                categoryFilter === cat
                  ? 'orbit-gradient-btn text-white'
                  : 'bg-[var(--bg-card-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {showSearch && (
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--accent-soft)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search communities by name or topic..."
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-sidebar)] text-sm text-white placeholder:text-[var(--text-secondary)]/70 focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] rounded-2xl shrink-0">
              <button
                type="button"
                onClick={() => setMembershipFilter('all')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                  membershipFilter === 'all'
                    ? 'bg-[#1E1E2B] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                All ({communities.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isGuest) {
                    onRequireAuth?.('view your joined communities');
                    return;
                  }
                  setMembershipFilter('joined');
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                  membershipFilter === 'joined'
                    ? 'bg-[#1E1E2B] text-[var(--accent-soft)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Joined ({joinedCommunityIds.size})
              </button>
            </div>
          </div>
        )}
      </div>

      {filteredCommunities.length === 0 ? (
        <EmptyState
          title={membershipFilter === 'joined' ? 'No joined communities yet' : 'No communities yet'}
          description={
            membershipFilter === 'joined'
              ? 'Join any public community to start participating in discussions.'
              : 'No communities match right now. Start the first space around Technology, Gaming, Students, Music, or Everyday Conversations.'
          }
          action={
            <button
              type="button"
              onClick={() => {
                if (membershipFilter === 'joined') {
                  setMembershipFilter('all');
                  return;
                }
                if (isGuest) {
                  onRequireAuth?.('create a community');
                  return;
                }
                setCreating(true);
              }}
              className="px-5 py-2.5 rounded-2xl orbit-gradient-btn text-white text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              {membershipFilter === 'joined' ? 'Browse All Communities' : 'Create Community'}
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-4">
          {filteredCommunities.map((circle) => {
            const isJoined = joinedCommunityIds.has(circle.id);
            const isOwner = circle.ownerId === currentUser.uid;
            const busy = joiningId === circle.id;
            const visual = getCategoryVisualStyle(circle.category);
            const CatIcon = visual.Icon;

            return (
              <div
                key={circle.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectCommunity(circle.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectCommunity(circle.id);
                  }
                }}
                className="relative aspect-[4/4.4] rounded-3xl overflow-hidden bg-[var(--bg-secondary)] border border-[var(--border-color)] hover:border-[var(--accent-border)] transition-all flex flex-col justify-between cursor-pointer group text-left shadow-[0_12px_32px_-16px_rgba(0,0,0,0.8)]"
              >
                {/* Cover Photo or Category Atmospheric Gradient */}
                {circle.coverUrl ? (
                  <img
                    src={resolveMediaUrl(circle.coverUrl)}
                    alt={circle.name}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div
                    className={`absolute inset-0 bg-gradient-to-br ${visual.gradient} flex items-center justify-center`}
                  >
                    <div className={`w-28 h-28 rounded-full blur-2xl ${visual.glow} -translate-y-4`} />
                    <CatIcon className="w-12 h-12 text-white/80 relative z-10 -translate-y-5 group-hover:scale-110 transition-transform duration-300" />
                  </div>
                )}

                {/* Bottom Scrim */}
                <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-primary)] via-[var(--bg-primary)]/45 to-transparent" />

                {/* Top Category / Privacy Marker */}
                <div className="relative z-10 p-3 flex items-center justify-between gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white/75 truncate">
                    {circle.category}
                  </span>
                  {circle.isPrivate && <Lock className="w-3.5 h-3.5 text-white/80 shrink-0" />}
                </div>

                {/* Bottom Info + Join CTA (Matching Screen 3!) */}
                <div className="relative z-10 p-3.5 sm:p-4 mt-auto flex items-end justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-soft)] truncate transition-colors">
                      {circle.name}
                    </h2>
                    <p className="text-[11px] text-[#B8B6C6] mt-0.5 tabular-nums truncate">
                      {circle.membersCount} {circle.membersCount === 1 ? 'member' : 'members'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={(e) => void handleQuickJoinToggle(e, circle)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all disabled:opacity-60 ${
                      isOwner
                        ? 'bg-white/15 text-[var(--text-primary)] border border-[var(--border-strong)]'
                        : isJoined
                          ? 'bg-white/15 text-[var(--accent-soft)] border border-[var(--accent-border)] hover:bg-white/20'
                          : 'orbit-gradient-btn text-white'
                    }`}
                  >
                    {busy
                      ? '...'
                      : isOwner
                        ? 'Owner'
                        : isJoined
                          ? 'Joined'
                          : circle.isPrivate
                            ? 'Request'
                            : 'Join'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Community Modal */}
      {creating && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--bg-sidebar)] border border-[var(--border-color)] rounded-3xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-white">Create Community</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setCreating(false)}
                className="p-1.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--subtle-overlay-strong)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleCreateCircle} className="space-y-4">
              <div className="relative h-28 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-sidebar)] overflow-hidden">
                {coverUrl ? (
                  <img
                    src={resolveMediaUrl(coverUrl)}
                    alt="Cover"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-secondary)]">
                    Optional cover image
                  </div>
                )}
                <label className="absolute right-3 bottom-3 px-3 py-1.5 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] hover:bg-[#242432] inline-flex items-center gap-1.5 cursor-pointer">
                  {uploadingCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                  Upload cover
                  <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">Community name</label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.COMMUNITY_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Student Corner or Tech Talk"
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-sidebar)] text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--border-color)] text-sm text-[var(--text-primary)] bg-[var(--bg-sidebar)] focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  {COMMUNITY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">Description</label>
                <textarea
                  rows={3}
                  required
                  maxLength={VALIDATION_LIMITS.COMMUNITY_DESC_MAX}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this community about?"
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-sidebar)] text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">Guidelines (optional)</label>
                <textarea
                  rows={2}
                  maxLength={VALIDATION_LIMITS.COMMUNITY_RULES_MAX}
                  value={rules}
                  onChange={(e) => setRules(e.target.value)}
                  placeholder="Community guidelines for members..."
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-sidebar)] text-sm text-white focus:border-[var(--accent-primary)] focus:outline-none resize-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="accent-[var(--accent-primary)]"
                />
                Private community (members require owner approval to join)
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="px-4 py-2 rounded-2xl border border-[var(--border-color)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingCover}
                  className="px-5 py-2 rounded-2xl orbit-gradient-btn text-white text-xs font-semibold disabled:opacity-60"
                >
                  {saving ? 'Creating...' : 'Create community'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
