import React from 'react';
import { sendPasswordResetEmail, signOut, type User as FirebaseUser } from 'firebase/auth';
import { Check, KeyRound, LogOut, Palette, Shield, ShieldBan, VolumeX } from 'lucide-react';
import { auth } from '../lib/firebase';
import { unblockUser, unmuteUser, updatePrivatePreferences } from '../lib/orbitApi';
import type { UserPrivateInfo, UserPublic } from '../types/orbit';
import { OrbitAvatar } from './OrbitBrand';
import { ThemeStudio } from './theme/ThemeStudio';

interface SettingsViewProps {
  authUser: FirebaseUser;
  currentUser: UserPublic;
  privateInfo: UserPrivateInfo | null;
  allUsers: UserPublic[];
  blockedUserIds: Set<string>;
  mutedUserIds: Set<string>;
  isGuest?: boolean;
  onExitGuest?: () => void;
  onOpenInvite?: () => void;
}

export function SettingsView({
  authUser,
  currentUser,
  privateInfo,
  allUsers,
  blockedUserIds,
  mutedUserIds,
  isGuest,
  onExitGuest,
  onOpenInvite,
}: SettingsViewProps) {
  const [section, setSection] = React.useState<'appearance' | 'privacy'>('appearance');
  const [isPrivateAccount, setIsPrivateAccount] = React.useState(currentUser.isPrivate);
  const [allowMessagesFrom, setAllowMessagesFrom] = React.useState<'everyone' | 'following'>(
    privateInfo?.allowMessagesFrom || 'everyone'
  );
  const [dob, setDob] = React.useState(privateInfo?.dob || '');
  const [showDob, setShowDob] = React.useState(privateInfo?.showDob || false);
  const [saving, setSaving] = React.useState(false);
  const [savedMsg, setSavedMsg] = React.useState('');
  const [resetMsg, setResetMsg] = React.useState('');

  React.useEffect(() => {
    setIsPrivateAccount(currentUser.isPrivate);
    if (privateInfo) {
      setAllowMessagesFrom(privateInfo.allowMessagesFrom);
      setDob(privateInfo.dob);
      setShowDob(privateInfo.showDob);
    }
  }, [currentUser.isPrivate, privateInfo]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      await updatePrivatePreferences(
        currentUser.uid,
        { allowMessagesFrom, showDob, dob },
        isPrivateAccount
      );
      setSavedMsg('Privacy settings saved.');
      setTimeout(() => setSavedMsg(''), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!authUser.email) return;
    await sendPasswordResetEmail(auth, authUser.email);
    setResetMsg(`Password reset email sent to ${authUser.email}.`);
  };

  const userMap = React.useMemo(() => {
    const m = new Map<string, UserPublic>();
    for (const u of allUsers) m.set(u.uid, u);
    return m;
  }, [allUsers]);

  const blockedUsers = Array.from(blockedUserIds)
    .map((id) => userMap.get(id))
    .filter((u): u is UserPublic => Boolean(u));

  const mutedUsers = Array.from(mutedUserIds)
    .map((id) => userMap.get(id))
    .filter((u): u is UserPublic => Boolean(u));

  const sectionSwitcher = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-color)]">
        <button
          type="button"
          onClick={() => setSection('privacy')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            section === 'privacy'
              ? 'bg-[var(--accent-tint)] text-[var(--accent-soft)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          Privacy &amp; Account
        </button>
        <button
          type="button"
          onClick={() => setSection('appearance')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            section === 'appearance'
              ? 'bg-[var(--accent-tint)] text-[var(--accent-soft)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          Appearance · Theme Studio
        </button>
      </div>
    </div>
  );

  if (section === 'appearance') {
    return (
      <div className="space-y-5">
        {sectionSwitcher}
        <ThemeStudio onOpenInvite={onOpenInvite} />
      </div>
    );
  }

  if (isGuest) {
    return (
      <div className="space-y-6">
        {sectionSwitcher}
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-2.5 mb-1">
            <Shield className="w-5 h-5 text-[var(--accent-soft)]" />
            <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">Settings &amp; Privacy</h1>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            You are currently exploring ORBIT as a guest. Your browsing session and Theme Studio preferences are saved on this device without creating a duplicate account.
          </p>
        </div>

        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">Guest session</p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Sign in or create an account to save privacy preferences, post thoughts, join live rooms, message friends, and customize your profile.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onExitGuest?.()}
            className="px-4 py-2 rounded-xl orbit-gradient-btn text-white text-xs font-medium inline-flex items-center gap-1.5 transition-all"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign in / Create Account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {sectionSwitcher}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2.5 mb-1">
          <Shield className="w-5 h-5 text-[var(--accent-soft)]" />
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">Settings &amp; Privacy</h1>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Control your account visibility, messaging access, and safety preferences.
        </p>

        <form onSubmit={handleSaveSettings} className="mt-6 space-y-5">
          <label className="flex items-start justify-between gap-4 p-4 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)] cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">Private account</p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                When enabled, new posts default to followers-only visibility.
              </p>
            </div>
            <input
              type="checkbox"
              checked={isPrivateAccount}
              onChange={(e) => setIsPrivateAccount(e.target.checked)}
              className="mt-1 accent-[var(--accent-primary)] w-4 h-4"
            />
          </label>

          <div className="p-4 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)]/60 space-y-2">
            <label htmlFor="msg-privacy" className="block text-sm font-semibold text-[var(--text-primary)]">
              Direct messages
            </label>
            <p className="text-xs text-[var(--text-secondary)]">Choose who can initiate private messages with you.</p>
            <select
              id="msg-privacy"
              value={allowMessagesFrom}
              onChange={(e) => setAllowMessagesFrom(e.target.value as 'everyone' | 'following')}
              className="mt-1 w-full sm:w-64 px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)] text-sm text-[var(--text-primary)] focus:bg-[var(--bg-card-elevated)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="everyone">Everyone on ORBIT</option>
              <option value="following">People I follow</option>
            </select>
          </div>

          <div className="p-4 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)]/60 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label htmlFor="settings-dob" className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5">
                Date of birth
              </label>
              <input
                id="settings-dob"
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)] text-sm text-[var(--text-primary)] focus:bg-[var(--bg-card-elevated)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showDob}
                onChange={(e) => setShowDob(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              Show date of birth on my profile
            </label>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {savedMsg ? (
              <span className="text-xs font-medium text-emerald-400 inline-flex items-center gap-1">
                <Check className="w-4 h-4" />
                {savedMsg}
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl orbit-gradient-btn text-white text-sm font-medium transition-all"
            >
              {saving ? 'Saving...' : 'Save preferences'}
            </button>
          </div>
        </form>
      </div>

      {/* Blocked & Muted Accounts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <ShieldBan className="w-4 h-4 text-[var(--accent-soft)]" />
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Blocked accounts ({blockedUsers.length})
            </h2>
          </div>
          {blockedUsers.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">No blocked accounts.</p>
          ) : (
            <div className="space-y-2">
              {blockedUsers.map((u) => (
                <div key={u.uid} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="xs" orbitRing={false} />
                    <span className="text-xs font-medium text-[var(--text-primary)] truncate">@{u.username}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void unblockUser(currentUser.uid, u.uid)}
                    className="text-xs text-[var(--accent-soft)] hover:underline shrink-0"
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <VolumeX className="w-4 h-4 text-[var(--accent-soft)]" />
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Muted accounts ({mutedUsers.length})
            </h2>
          </div>
          {mutedUsers.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">No muted accounts.</p>
          ) : (
            <div className="space-y-2">
              {mutedUsers.map((u) => (
                <div key={u.uid} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="xs" orbitRing={false} />
                    <span className="text-xs font-medium text-[var(--text-primary)] truncate">@{u.username}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void unmuteUser(currentUser.uid, u.uid)}
                    className="text-xs text-[var(--accent-soft)] hover:underline shrink-0"
                  >
                    Unmute
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Account & Session */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[var(--text-primary)]">Account session</p>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {isGuest ? 'Exploring as Guest Explorer' : `Signed in as ${authUser.email}`}
          </p>
          {resetMsg && <p className="mt-1 text-xs text-[var(--accent-soft)]">{resetMsg}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {!isGuest && (
            <button
              type="button"
              onClick={() => void handleSendPasswordReset()}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)] hover:bg-[var(--hover-background)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Reset password
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isGuest && onExitGuest) {
                onExitGuest();
              } else {
                void signOut(auth);
              }
            }}
            className="px-3.5 py-2 rounded-xl border border-red-500/30 bg-red-500/15 hover:bg-red-500/25 text-xs font-medium text-red-300 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            {isGuest ? 'Sign in / Create Account' : 'Sign out'}
          </button>
        </div>
      </div>
    </div>
  );
}
