import React from 'react';
import {
  Camera,
  Check,
  Crown,
  Download,
  Forward,
  Loader2,
  LogOut,
  Search,
  Settings2,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { downloadChatMedia, uploadOrbitMedia } from '../lib/media';
import {
  addGroupMembers,
  createGroupConversation,
  deduplicateUsers,
  forwardMessage,
  leaveGroupConversation,
  removeGroupMember,
  toggleGroupAdmin,
  updateGroupInfo,
} from '../lib/orbitApi';
import { formatReadableError, resolveMediaUrl, VALIDATION_LIMITS } from '../lib/validation';
import type { Conversation, Message, UserPresence, UserPublic } from '../types/orbit';
import { OrbitAvatar } from './OrbitBrand';

export function CreateGroupModal({
  open,
  currentUser,
  allUsers,
  blockedUserIds,
  onClose,
  onCreated,
}: {
  open: boolean;
  currentUser: UserPublic;
  allUsers: UserPublic[];
  blockedUserIds: Set<string>;
  onClose: () => void;
  onCreated: (conv: Conversation) => void;
}) {
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [avatarUrl, setAvatarUrl] = React.useState('');
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState('');
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [creating, setCreating] = React.useState(false);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    if (!open) {
      setName('');
      setDescription('');
      setAvatarUrl('');
      setSearchTerm('');
      setSelectedIds(new Set());
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const eligibleUsers = deduplicateUsers(allUsers).filter(
    (u) => u.uid !== currentUser.uid && !blockedUserIds.has(u.uid)
  );
  const filteredUsers = eligibleUsers.filter((u) => {
    const q = searchTerm.trim().toLowerCase().replace(/^@/, '');
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q)
    );
  });

  const toggleMember = (uid: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) {
        next.delete(uid);
      } else {
        if (next.size + 1 >= VALIDATION_LIMITS.GROUP_MEMBERS_MAX) return prev;
        next.add(uid);
      }
      return next;
    });
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingAvatar(true);
    setError('');
    try {
      const res = await uploadOrbitMedia(file);
      if (res.mediaType !== 'image') {
        throw new Error('Group photo must be an image.');
      }
      setAvatarUrl(res.url);
    } catch (e) {
      setError(formatReadableError(e, 'Could not upload group photo.'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setError('');
    const members = eligibleUsers.filter((u) => selectedIds.has(u.uid));
    if (members.length === 0) {
      setError('Select at least 1 person to add to your group.');
      return;
    }
    setCreating(true);
    try {
      const conv = await createGroupConversation({
        creator: currentUser,
        name,
        description,
        avatarUrl,
        memberUsers: members,
      });
      onCreated(conv);
      onClose();
    } catch (e) {
      setError(formatReadableError(e, 'Could not create group chat.'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[var(--border-color)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--accent-soft)]" />
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Create Group Chat</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center gap-3.5">
            <label className="relative cursor-pointer group shrink-0">
              <div className="w-14 h-14 rounded-full bg-[var(--accent-tint)] border border-[var(--accent-border)] overflow-hidden flex items-center justify-center">
                {avatarUrl ? (
                  <img src={resolveMediaUrl(avatarUrl)} alt="Group avatar" className="w-full h-full object-cover" />
                ) : (
                  <Camera className="w-5 h-5 text-[var(--accent-soft)]" />
                )}
              </div>
              {uploadingAvatar && (
                <div className="absolute inset-0 rounded-full bg-black/60 flex items-center justify-center">
                  <Loader2 className="w-4 h-4 text-white animate-spin" />
                </div>
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
              />
            </label>
            <div className="flex-1 space-y-2">
              <input
                type="text"
                required
                minLength={VALIDATION_LIMITS.GROUP_NAME_MIN}
                maxLength={VALIDATION_LIMITS.GROUP_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Group name (e.g. Design Crew)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--hover-background)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-card-elevated)] focus:border-[var(--accent-border)] focus:outline-none"
              />
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.GROUP_DESC_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Group topic or description (optional)"
                className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--hover-background)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-card-elevated)] focus:border-[var(--accent-border)] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Add Members ({selectedIds.size} selected)
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Up to {VALIDATION_LIMITS.GROUP_MEMBERS_MAX - 1} people
              </span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search ORBIT users..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--hover-background)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-card-elevated)] focus:border-[var(--accent-border)] focus:outline-none"
              />
            </div>
            <div className="max-h-52 overflow-y-auto divide-y divide-[var(--border-subtle)] border border-[var(--border-color)] rounded-xl bg-[var(--input-background)]">
              {filteredUsers.length === 0 ? (
                <p className="p-4 text-center text-xs text-[var(--text-secondary)]">
                  No registered users found.
                </p>
              ) : (
                filteredUsers.map((u) => {
                  const checked = selectedIds.has(u.uid);
                  return (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => toggleMember(u.uid)}
                      className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${
                        checked ? 'bg-[var(--accent-tint)]' : 'hover:bg-[var(--subtle-overlay)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="xs" orbitRing={false} />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {u.displayName}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">@{u.username}</p>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 ${
                          checked
                            ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--button-primary-text)]'
                            : 'border-[var(--border-strong)] bg-[var(--bg-card-elevated)]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[var(--border-color)] text-xs font-medium text-[var(--text-body)] hover:text-[var(--text-primary)] hover:bg-[var(--subtle-overlay)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || uploadingAvatar || name.trim().length < 2 || selectedIds.size === 0}
              className="px-4 py-2 rounded-xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Group
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function GroupInfoModal({
  open,
  conversation,
  currentUser,
  allUsers,
  presenceMap,
  onClose,
  onOpenProfile,
  onLeftGroup,
}: {
  open: boolean;
  conversation: Conversation;
  currentUser: UserPublic;
  allUsers: UserPublic[];
  presenceMap: Record<string, UserPresence>;
  onClose: () => void;
  onOpenProfile: (uid: string) => void;
  onLeftGroup: () => void;
}) {
  const isAdmin = Boolean(conversation.adminIds?.includes(currentUser.uid));
  const canEditInfo = isAdmin || !conversation.onlyAdminsCanEditInfo;

  const [groupName, setGroupName] = React.useState(conversation.groupName || '');
  const [groupDesc, setGroupDesc] = React.useState(conversation.groupDescription || '');
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [savingInfo, setSavingInfo] = React.useState(false);
  const [addSearch, setAddSearch] = React.useState('');
  const [showAddMembers, setShowAddMembers] = React.useState(false);
  const [busyAction, setBusyAction] = React.useState('');
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    setGroupName(conversation.groupName || '');
    setGroupDesc(conversation.groupDescription || '');
    setError('');
  }, [conversation.id, conversation.groupName, conversation.groupDescription, open]);

  if (!open) return null;

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditInfo || savingInfo) return;
    setSavingInfo(true);
    setError('');
    try {
      await updateGroupInfo(conversation.id, {
        groupName,
        groupDescription: groupDesc,
      });
    } catch (err) {
      setError(formatReadableError(err, 'Could not update group info.'));
    } finally {
      setSavingInfo(false);
    }
  };

  const handleAvatarChange = async (file: File | undefined) => {
    if (!file || !canEditInfo) return;
    setUploadingAvatar(true);
    setError('');
    try {
      const res = await uploadOrbitMedia(file);
      if (res.mediaType !== 'image') throw new Error('Select an image file.');
      await updateGroupInfo(conversation.id, { groupAvatarUrl: res.url });
    } catch (err) {
      setError(formatReadableError(err, 'Could not update group photo.'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleTogglePermission = async (
    field: 'onlyAdminsCanEditInfo' | 'onlyAdminsCanMessage',
    nextVal: boolean
  ) => {
    if (!isAdmin) return;
    setBusyAction(field);
    setError('');
    try {
      await updateGroupInfo(conversation.id, { [field]: nextVal });
    } catch (err) {
      setError(formatReadableError(err, 'Could not update group setting.'));
    } finally {
      setBusyAction('');
    }
  };

  const handleLeave = async () => {
    setBusyAction('leave');
    setError('');
    try {
      await leaveGroupConversation(conversation, currentUser.uid);
      onClose();
      onLeftGroup();
    } catch (err) {
      setError(formatReadableError(err, 'Could not leave group.'));
    } finally {
      setBusyAction('');
    }
  };

  const nonMembers = deduplicateUsers(allUsers).filter((u) => {
    if (conversation.participantIds.includes(u.uid)) return false;
    const q = addSearch.trim().toLowerCase().replace(/^@/, '');
    if (!q) return true;
    return u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[var(--border-color)] flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Group Info &amp; Members</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close group info"
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Group Identity Form */}
          <form onSubmit={handleSaveInfo} className="space-y-3">
            <div className="flex items-center gap-3.5">
              <label className={`relative shrink-0 ${canEditInfo ? 'cursor-pointer' : ''}`}>
                <OrbitAvatar
                  src={conversation.groupAvatarUrl || ''}
                  name={conversation.groupName || 'Group'}
                  size="md"
                />
                {canEditInfo && (
                  <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[var(--accent-primary)] text-[var(--button-primary-text)] flex items-center justify-center shadow-xs">
                    {uploadingAvatar ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Camera className="w-3 h-3" />
                    )}
                  </span>
                )}
                {canEditInfo && (
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => void handleAvatarChange(e.target.files?.[0])}
                  />
                )}
              </label>
              <div className="flex-1 space-y-2">
                <input
                  type="text"
                  disabled={!canEditInfo}
                  minLength={VALIDATION_LIMITS.GROUP_NAME_MIN}
                  maxLength={VALIDATION_LIMITS.GROUP_NAME_MAX}
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--hover-background)] text-sm font-semibold text-[var(--text-primary)] focus:bg-[var(--bg-card-elevated)] focus:border-[var(--accent-border)] focus:outline-none disabled:opacity-70"
                />
                <input
                  type="text"
                  disabled={!canEditInfo}
                  maxLength={VALIDATION_LIMITS.GROUP_DESC_MAX}
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="Add a group description..."
                  className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--hover-background)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-card-elevated)] focus:border-[var(--accent-border)] focus:outline-none disabled:opacity-70"
                />
              </div>
            </div>
            {canEditInfo &&
              (groupName !== (conversation.groupName || '') ||
                groupDesc !== (conversation.groupDescription || '')) && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingInfo || groupName.trim().length < 2}
                    className="px-3.5 py-1.5 rounded-xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {savingInfo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Changes
                  </button>
                </div>
              )}
          </form>

          {/* Admin Permissions */}
          {isAdmin && (
            <div className="p-3.5 rounded-xl bg-[var(--hover-background)] border border-[var(--border-color)] space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Settings2 className="w-3.5 h-3.5 text-[var(--accent-soft)]" />
                <span>Admin Permissions</span>
              </div>
              <label className="flex items-center justify-between gap-3 text-xs text-[var(--text-body)] cursor-pointer">
                <span>Only admins can edit group info</span>
                <input
                  type="checkbox"
                  disabled={busyAction === 'onlyAdminsCanEditInfo'}
                  checked={Boolean(conversation.onlyAdminsCanEditInfo)}
                  onChange={(e) =>
                    void handleTogglePermission('onlyAdminsCanEditInfo', e.target.checked)
                  }
                  className="accent-[var(--accent-primary)] w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-xs text-[var(--text-body)] cursor-pointer">
                <span>Only admins can send messages</span>
                <input
                  type="checkbox"
                  disabled={busyAction === 'onlyAdminsCanMessage'}
                  checked={Boolean(conversation.onlyAdminsCanMessage)}
                  onChange={(e) =>
                    void handleTogglePermission('onlyAdminsCanMessage', e.target.checked)
                  }
                  className="accent-[var(--accent-primary)] w-4 h-4"
                />
              </label>
            </div>
          )}

          {/* Members List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Members ({conversation.participantIds.length})
              </span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAddMembers((v) => !v)}
                  className="px-2.5 py-1 rounded-xl bg-[var(--accent-tint)] hover:bg-[var(--accent-primary)] text-[var(--accent-soft)] hover:text-[var(--button-primary-text)] text-xs font-medium inline-flex items-center gap-1 transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Add People
                </button>
              )}
            </div>

            {showAddMembers && isAdmin && (
              <div className="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--hover-background)] space-y-2">
                <input
                  type="text"
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder="Search registered users to add..."
                  className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-border)] focus:outline-none"
                />
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {nonMembers.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-secondary)] py-2 text-center">
                      No other registered users available to add.
                    </p>
                  ) : (
                    nonMembers.slice(0, 20).map((u) => (
                      <div
                        key={u.uid}
                        className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="xs" orbitRing={false} />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{u.displayName}</p>
                            <p className="text-[10px] text-[var(--text-secondary)] truncate">@{u.username}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction === `add_${u.uid}`}
                          onClick={async () => {
                            setBusyAction(`add_${u.uid}`);
                            setError('');
                            try {
                              await addGroupMembers(conversation, [u]);
                            } catch (err) {
                              setError(formatReadableError(err, 'Could not add member.'));
                            } finally {
                              setBusyAction('');
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg orbit-gradient-btn text-white text-[11px] font-semibold disabled:opacity-50"
                        >
                          Add
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-color)] rounded-xl bg-[var(--input-background)]">
              {conversation.participantIds.map((memberUid) => {
                const userObj = allUsers.find((u) => u.uid === memberUid);
                const meta = conversation.participantMeta?.[memberUid];
                const displayName =
                  memberUid === currentUser.uid
                    ? `${currentUser.displayName} (You)`
                    : userObj?.displayName || meta?.displayName || 'ORBIT Member';
                const username = userObj?.username || meta?.username || '';
                const avatar = userObj?.avatarUrl || meta?.avatarUrl || '';
                const memberIsAdmin = Boolean(conversation.adminIds?.includes(memberUid));
                const isOnline = Boolean(presenceMap[memberUid]?.online);

                return (
                  <div
                    key={memberUid}
                    className="p-2.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProfile(memberUid);
                      }}
                      className="flex items-center gap-2.5 min-w-0 text-left"
                    >
                      <div className="relative shrink-0">
                        <OrbitAvatar src={avatar} name={displayName} size="xs" orbitRing={false} />
                        {isOnline && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[var(--input-background)]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-semibold text-[var(--text-primary)] truncate hover:text-[var(--accent-soft)]">
                            {displayName}
                          </p>
                          {memberIsAdmin && (
                            <span className="px-1.5 py-0.2 rounded bg-[var(--accent-tint)] text-[var(--accent-soft)] text-[10px] font-semibold inline-flex items-center gap-0.5 shrink-0">
                              <Crown className="w-2.5 h-2.5" />
                              Admin
                            </span>
                          )}
                        </div>
                        {username && (
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">@{username}</p>
                        )}
                      </div>
                    </button>

                    {isAdmin && memberUid !== currentUser.uid && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busyAction === `admin_${memberUid}`}
                          title={memberIsAdmin ? 'Remove admin' : 'Make admin'}
                          onClick={async () => {
                            setBusyAction(`admin_${memberUid}`);
                            setError('');
                            try {
                              await toggleGroupAdmin(conversation, memberUid, !memberIsAdmin);
                            } catch (err) {
                              setError(formatReadableError(err, 'Could not update admin status.'));
                            } finally {
                              setBusyAction('');
                            }
                          }}
                          className={`p-1.5 rounded-lg border text-[11px] transition-colors ${
                            memberIsAdmin
                              ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-soft)]'
                              : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--accent-soft)]'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === `rm_${memberUid}`}
                          title="Remove from group"
                          onClick={async () => {
                            setBusyAction(`rm_${memberUid}`);
                            setError('');
                            try {
                              await removeGroupMember(conversation, memberUid);
                            } catch (err) {
                              setError(formatReadableError(err, 'Could not remove member.'));
                            } finally {
                              setBusyAction('');
                            }
                          }}
                          className="p-1.5 rounded-lg border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Leave Group */}
          <div className="pt-2 border-t border-[var(--border-color)]">
            <button
              type="button"
              disabled={busyAction === 'leave'}
              onClick={() => void handleLeave()}
              className="w-full py-2.5 px-4 rounded-xl border border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {busyAction === 'leave' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogOut className="w-4 h-4" />
              )}
              Leave Group
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ForwardMessageModal({
  message,
  senderName,
  currentUser,
  allUsers,
  conversations,
  onClose,
  onForwarded,
}: {
  message: Message | null;
  senderName: string;
  currentUser: UserPublic;
  allUsers: UserPublic[];
  conversations: Conversation[];
  onClose: () => void;
  onForwarded: (targetConv: Conversation) => void;
}) {
  const [search, setSearch] = React.useState('');
  const [forwardingId, setForwardingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    setSearch('');
    setError('');
  }, [message?.id]);

  if (!message) return null;

  const filteredConvs = conversations.filter((conv) => {
    const q = search.trim().toLowerCase();
    if (conv.type === 'group') {
      const gName = conv.groupName || 'Group chat';
      return !q || gName.toLowerCase().includes(q);
    }
    const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
    const peer = allUsers.find((u) => u.uid === peerId);
    const meta = conv.participantMeta?.[peerId];
    const name = peer?.displayName || meta?.displayName || '';
    const username = peer?.username || meta?.username || '';
    return !q || name.toLowerCase().includes(q) || username.toLowerCase().includes(q);
  });

  const handleForward = async (targetConv: Conversation) => {
    if (forwardingId) return;
    setForwardingId(targetConv.id);
    setError('');
    try {
      await forwardMessage({
        sourceMessage: message,
        targetConversation: targetConv,
        sender: currentUser,
        forwardedFromName: senderName,
      });
      onForwarded(targetConv);
      onClose();
    } catch (err) {
      setError(formatReadableError(err, 'Could not forward message.'));
    } finally {
      setForwardingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl w-full max-w-sm max-h-[80vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-4 py-3.5 border-b border-[var(--border-color)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Forward className="w-4 h-4 text-[var(--accent-soft)]" />
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">Forward Message</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close forward modal"
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-[var(--border-color)]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats or groups..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--hover-background)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-card-elevated)] focus:border-[var(--accent-border)] focus:outline-none"
            />
          </div>
          {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
          {filteredConvs.length === 0 ? (
            <p className="p-6 text-center text-xs text-[var(--text-secondary)]">No matching conversations.</p>
          ) : (
            filteredConvs.map((conv) => {
              const isGroup = conv.type === 'group';
              const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
              const peer = allUsers.find((u) => u.uid === peerId);
              const meta = conv.participantMeta?.[peerId];
              const title = isGroup
                ? conv.groupName || 'Group Chat'
                : peer?.displayName || meta?.displayName || 'ORBIT Member';
              const avatar = isGroup
                ? conv.groupAvatarUrl || ''
                : peer?.avatarUrl || meta?.avatarUrl || '';

              return (
                <button
                  key={conv.id}
                  type="button"
                  disabled={Boolean(forwardingId)}
                  onClick={() => void handleForward(conv)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--subtle-overlay)] text-left transition-colors disabled:opacity-50"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <OrbitAvatar src={avatar} name={title} size="xs" orbitRing={false} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {isGroup
                          ? `${conv.participantIds.length} members`
                          : `@${peer?.username || meta?.username || 'orbit'}`}
                      </p>
                    </div>
                  </div>
                  {forwardingId === conv.id ? (
                    <Loader2 className="w-4 h-4 text-[var(--accent-soft)] animate-spin shrink-0" />
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--accent-tint)] text-[var(--accent-soft)] text-[11px] font-semibold shrink-0">
                      Send
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function MediaLightboxModal({
  preview,
  onClose,
}: {
  preview: { resolvedUrl: string; mediaUrl: string; fileName: string } | null;
  onClose: () => void;
}) {
  if (!preview) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl flex items-center justify-between text-white mb-3"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-xs font-medium truncate max-w-xs sm:max-w-md">
          {preview.fileName}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void downloadChatMedia(preview.mediaUrl, preview.fileName)}
            className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      <img
        src={preview.resolvedUrl}
        alt={preview.fileName}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[82vh] max-w-full rounded-xl object-contain shadow-2xl"
      />
    </div>
  );
}
