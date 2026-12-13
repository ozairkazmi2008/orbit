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
  Camera,
  Check,
  Lock,
  Loader2,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  approveMemberRequest,
  createCommunity,
  getUserPublic,
  joinOrRequestCommunity,
  leaveCommunity,
  rejectMemberRequest,
} from '../lib/orbitApi';
import { uploadOrbitMedia } from '../lib/media';
import { COMMUNITY_CATEGORIES, VALIDATION_LIMITS } from '../lib/validation';
import type { Community, CommunityMember, Post, UserPublic } from '../types/orbit';
import { EmptyState, OrbitAvatar } from './OrbitBrand';
import { PostCard } from './PostCard';
import { PostComposer } from './PostComposer';

interface GravityCirclesViewProps {
  currentUser: UserPublic;
  communities: Community[];
  selectedCommunityId: string | null;
  onSelectCommunity: (id: string | null) => void;
  bookmarkedPostIds: Set<string>;
  onOpenProfile: (uid: string) => void;
  onReportPost: (post: Post) => void;
  onSearchTag: (tag: string) => void;
}

export function GravityCirclesView({
  currentUser,
  communities,
  selectedCommunityId,
  onSelectCommunity,
  bookmarkedPostIds,
  onOpenProfile,
  onReportPost,
  onSearchTag,
}: GravityCirclesViewProps) {
  const [searchTerm, setSearchTerm] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('All');
  const [creating, setCreating] = React.useState(false);

  // Create circle form
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [category, setCategory] = React.useState<string>(COMMUNITY_CATEGORIES[0]);
  const [rules, setRules] = React.useState('');
  const [coverUrl, setCoverUrl] = React.useState('');
  const [isPrivate, setIsPrivate] = React.useState(false);
  const [uploadingCover, setUploadingCover] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  // Selected circle live details
  const selectedCommunity = communities.find((c) => c.id === selectedCommunityId) || null;
  const [members, setMembers] = React.useState<CommunityMember[]>([]);
  const [memberUsers, setMemberUsers] = React.useState<Record<string, UserPublic>>({});
  const [circlePosts, setCirclePosts] = React.useState<Post[]>([]);
  const [loadingCircle, setLoadingCircle] = React.useState(false);

  React.useEffect(() => {
    if (!selectedCommunityId) return;
    setLoadingCircle(true);
    const membersPath = `communities/${selectedCommunityId}/members`;
    const unsubMembers = onSnapshot(
      query(collection(db, 'communities', selectedCommunityId, 'members'), limit(100)),
      async (snap) => {
        const list = snap.docs.map((d) => d.data() as CommunityMember);
        setMembers(list);
        const userEntries = await Promise.all(
          list.map(async (m) => {
            const u = await getUserPublic(m.userId);
            return [m.userId, u] as const;
          })
        );
        const map: Record<string, UserPublic> = {};
        for (const [uid, u] of userEntries) {
          if (u) map[uid] = u;
        }
        setMemberUsers(map);
        setLoadingCircle(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, membersPath);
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
        // Community posts may be restricted until membership is active for private circles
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
      if (res.mediaType !== 'image') throw new Error('Please upload an image for the circle cover.');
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
      setError(err instanceof Error ? err.message : 'Could not create Gravity Circle.');
    } finally {
      setSaving(false);
    }
  };

  const filteredCommunities = communities.filter((c) => {
    const matchesCat = categoryFilter === 'All' || c.category === categoryFilter;
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !term ||
      c.name.toLowerCase().includes(term) ||
      c.description.toLowerCase().includes(term) ||
      c.category.toLowerCase().includes(term);
    return matchesCat && matchesSearch;
  });

  if (selectedCommunity) {
    const myMembership = members.find((m) => m.userId === currentUser.uid) || null;
    const isOwner = selectedCommunity.ownerId === currentUser.uid;
    const isActiveMember = myMembership?.status === 'active';
    const isPending = myMembership?.status === 'pending';
    const activeMembers = members.filter((m) => m.status === 'active');
    const pendingRequests = members.filter((m) => m.status === 'pending');

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onSelectCommunity(null)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6265] hover:text-[#1B1718]"
        >
          <ArrowLeft className="w-4 h-4" />
          All Gravity Circles
        </button>

        <div className="bg-white border border-[#EDE1E3] rounded-2xl overflow-hidden shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
          <div className="h-44 bg-gradient-to-r from-[#FCEAEA] to-[#FFE5D6]/70 relative">
            {selectedCommunity.coverUrl ? (
              <img
                src={selectedCommunity.coverUrl}
                alt={selectedCommunity.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Users className="w-10 h-10 text-[#D85465]/45" />
              </div>
            )}
          </div>

          <div className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-[#1B1718]">
                    {selectedCommunity.name}
                  </h1>
                  {selectedCommunity.isPrivate && (
                    <Lock className="w-4 h-4 text-[#6E6265]" aria-label="Private circle" />
                  )}
                </div>
                <p className="mt-1 text-xs text-[#6E6265] tabular-nums">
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
                      className="px-4 py-2 rounded-xl border border-[#EDE1E3] text-xs font-medium text-[#1B1718] hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors"
                    >
                      Leave circle
                    </button>
                  ) : isPending ? (
                    <button
                      type="button"
                      onClick={() => void leaveCommunity(selectedCommunity, currentUser.uid, false)}
                      className="px-4 py-2 rounded-xl border border-[#EDE1E3] bg-[#FDF5F6] text-xs font-medium text-[#6E6265]"
                    >
                      Request pending · Cancel
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void joinOrRequestCommunity(selectedCommunity, currentUser)}
                      className="px-4 py-2 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-xs font-medium transition-colors"
                    >
                      {selectedCommunity.isPrivate ? 'Request to join' : 'Join circle'}
                    </button>
                  )}
                </div>
              )}
            </div>

            <p className="mt-4 text-sm text-[#1B1718] leading-relaxed">
              {selectedCommunity.description}
            </p>

            {selectedCommunity.rules && (
              <div className="mt-5 pt-4 border-t border-[#EDE1E3]">
                <h2 className="text-xs font-semibold text-[#1B1718] mb-1.5">Community guidelines</h2>
                <p className="text-xs text-[#6E6265] whitespace-pre-wrap leading-relaxed">
                  {selectedCommunity.rules}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Owner Membership Request Queue */}
        {isOwner && pendingRequests.length > 0 && (
          <div className="bg-white border border-[#EDE1E3] rounded-2xl p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
            <h2 className="font-display text-sm font-bold text-[#1B1718] mb-3">
              Pending membership requests ({pendingRequests.length})
            </h2>
            <div className="space-y-2.5">
              {pendingRequests.map((req) => {
                const u = memberUsers[req.userId];
                return (
                  <div
                    key={req.userId}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#FDF5F6]"
                  >
                    <div className="flex items-center gap-2.5">
                      <OrbitAvatar src={u?.avatarUrl} name={u?.displayName || ''} size="sm" orbitRing={false} />
                      <div>
                        <p className="text-xs font-semibold text-[#1B1718]">
                          {u?.displayName || 'Member'}
                        </p>
                        <p className="text-[11px] text-[#6E6265]">@{u?.username || req.userId}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void approveMemberRequest(selectedCommunity, currentUser, req.userId)
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-xs font-medium inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void rejectMemberRequest(selectedCommunity.id, req.userId)
                        }
                        className="px-3 py-1.5 rounded-xl border border-[#EDE1E3] bg-white text-xs font-medium text-[#6E6265] hover:bg-[#FDF5F6]"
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
            {isActiveMember ? (
              <PostComposer currentUser={currentUser} community={selectedCommunity} />
            ) : (
              <div className="bg-white border border-[#EDE1E3] rounded-2xl p-5 text-sm text-[#6E6265] shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
                {selectedCommunity.isPrivate
                  ? 'Join this private Gravity Circle to view and publish discussions.'
                  : 'Join this Gravity Circle to publish posts and join the discussion.'}
              </div>
            )}

            {selectedCommunity.isPrivate && !isActiveMember ? null : circlePosts.length === 0 ? (
              <EmptyState
                title="No discussions yet"
                description="Be the first member to share an update in this Gravity Circle."
                illustration="circles"
              />
            ) : (
              circlePosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={currentUser}
                  isBookmarked={bookmarkedPostIds.has(post.id)}
                  onOpenProfile={onOpenProfile}
                  onOpenCommunity={(cid) => onSelectCommunity(cid)}
                  onSearchTag={onSearchTag}
                  onReportPost={onReportPost}
                />
              ))
            )}
          </div>

          {/* Members Column */}
          <div className="lg:col-span-4 bg-white border border-[#EDE1E3] rounded-2xl p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
            <h2 className="font-display text-sm font-bold text-[#1B1718] mb-3">
              Members ({activeMembers.length})
            </h2>
            {loadingCircle ? (
              <p className="text-xs text-[#6E6265]">Loading members...</p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {activeMembers.map((m) => {
                  const u = memberUsers[m.userId];
                  return (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => onOpenProfile(m.userId)}
                      className="w-full flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-[#FDF5F6] text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OrbitAvatar src={u?.avatarUrl} name={u?.displayName || ''} size="xs" orbitRing={false} />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#1B1718] truncate">
                            {u?.displayName || 'Member'}
                          </p>
                          <p className="text-[11px] text-[#6E6265] truncate">
                            @{u?.username || m.userId}
                          </p>
                        </div>
                      </div>
                      {m.role === 'owner' && (
                        <span className="text-[11px] font-medium text-[#C44556] shrink-0">Owner</span>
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

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#EDE1E3] rounded-2xl p-5 sm:p-6 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-[#1B1718]">Gravity Circles</h1>
            <p className="text-xs text-[#6E6265] mt-0.5">
              Interest-driven communities built around real shared passions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="px-4 py-2 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Create Gravity Circle
          </button>
        </div>

        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6E6265] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search communities by name or topic..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-[#EDE1E3] bg-[#FDF5F6] text-sm text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-[#EDE1E3] bg-white text-xs font-medium text-[#1B1718]"
          >
            <option value="All">All categories</option>
            {COMMUNITY_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredCommunities.length === 0 ? (
        <EmptyState
          title="Find your Gravity Circle."
          description="No Gravity Circles match yet. Start the first community around a topic you love."
          illustration="circles"
          action={
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="px-4 py-2 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-sm font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Create a Circle
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCommunities.map((circle) => (
            <button
              key={circle.id}
              type="button"
              onClick={() => onSelectCommunity(circle.id)}
              className="text-left bg-white border border-[#EDE1E3] hover:border-[#D85465]/40 rounded-2xl overflow-hidden shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)] transition-colors flex flex-col"
            >
              <div className="h-28 bg-gradient-to-r from-[#FCEAEA] to-[#FFE5D6]/60 w-full relative">
                {circle.coverUrl ? (
                  <img
                    src={circle.coverUrl}
                    alt={circle.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Users className="w-7 h-7 text-[#D85465]/50" />
                  </div>
                )}
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-[#1B1718] truncate">
                      {circle.name}
                    </h2>
                    {circle.isPrivate && <Lock className="w-3.5 h-3.5 text-[#6E6265] shrink-0" />}
                  </div>
                  <p className="mt-1 text-xs text-[#6E6265] line-clamp-2 leading-relaxed">
                    {circle.description}
                  </p>
                </div>
                <p className="mt-3 pt-3 border-t border-[#EDE1E3] text-xs text-[#6E6265] tabular-nums">
                  {circle.category} · {circle.membersCount}{' '}
                  {circle.membersCount === 1 ? 'member' : 'members'} · {circle.postsCount}{' '}
                  {circle.postsCount === 1 ? 'post' : 'posts'}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Create Community Modal */}
      {creating && (
        <div className="fixed inset-0 z-50 bg-[#1B1718]/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#EDE1E3] rounded-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#1B1718]">Create Gravity Circle</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setCreating(false)}
                className="p-1.5 rounded-xl text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleCreateCircle} className="space-y-4">
              <div className="relative h-28 rounded-xl border border-[#EDE1E3] bg-[#FDF5F6] overflow-hidden">
                {coverUrl ? (
                  <img src={coverUrl} alt="Cover" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-[#6E6265]">
                    Optional cover image
                  </div>
                )}
                <label className="absolute right-3 bottom-3 px-3 py-1.5 rounded-xl bg-white border border-[#EDE1E3] text-xs font-medium text-[#1B1718] hover:bg-[#FDF5F6] inline-flex items-center gap-1.5 cursor-pointer">
                  {uploadingCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                  Upload cover
                  <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B1718] mb-1.5">Circle name</label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.COMMUNITY_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Analog Photography"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B1718] mb-1.5">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#EDE1E3] text-sm text-[#1B1718] bg-white"
                >
                  {COMMUNITY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B1718] mb-1.5">Description</label>
                <textarea
                  rows={3}
                  required
                  maxLength={VALIDATION_LIMITS.COMMUNITY_DESC_MAX}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this Gravity Circle about?"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1B1718] mb-1.5">Rules (optional)</label>
                <textarea
                  rows={2}
                  maxLength={VALIDATION_LIMITS.COMMUNITY_RULES_MAX}
                  value={rules}
                  onChange={(e) => setRules(e.target.value)}
                  placeholder="Community guidelines for members..."
                  className="w-full px-3.5 py-2 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none resize-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#1B1718] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="accent-[#D85465]"
                />
                Private circle (members require owner approval to join)
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#EDE1E3]">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="px-4 py-2 rounded-xl border border-[#EDE1E3] text-xs font-medium text-[#6E6265] hover:bg-[#FDF5F6]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingCover}
                  className="px-4 py-2 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-xs font-medium disabled:opacity-60"
                >
                  {saving ? 'Creating...' : 'Create circle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
