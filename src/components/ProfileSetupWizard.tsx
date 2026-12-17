import React from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { Camera, Check, Globe, Loader2, MapPin, Plus, X } from 'lucide-react';
import {
  checkUsernameAvailable,
  claimUsernameAndCreateProfile,
  updateUserProfile,
} from '../lib/orbitApi';
import { uploadOrbitMedia } from '../lib/media';
import {
  CURATED_INTERESTS,
  formatReadableError,
  isValidUsername,
  normalizeUsername,
  resolveMediaUrl,
  VALIDATION_LIMITS,
} from '../lib/validation';
import type { UserPrivateInfo, UserPublic } from '../types/orbit';
import { OrbitAvatar, OrbitWordmark } from './OrbitBrand';

interface ProfileSetupWizardProps {
  authUser: FirebaseUser;
  existingProfile: UserPublic | null;
  existingPrivate: UserPrivateInfo | null;
  isEditingExisting?: boolean;
  onComplete: () => Promise<void>;
  onCancel?: () => void;
}

export function ProfileSetupWizard({
  authUser,
  existingProfile,
  existingPrivate,
  isEditingExisting = false,
  onComplete,
  onCancel,
}: ProfileSetupWizardProps) {
  const pendingRegRaw =
    localStorage.getItem(`orbit_pending_reg_${authUser.uid}`) ||
    sessionStorage.getItem(`orbit_pending_reg_${authUser.uid}`);
  const pendingReg = pendingRegRaw
    ? (JSON.parse(pendingRegRaw) as { displayName?: string; username?: string })
    : null;

  const suggestedHandle = existingProfile?.username || pendingReg?.username || '';
  const suggestedName =
    existingProfile?.displayName || pendingReg?.displayName || authUser.displayName || '';

  const [displayName, setDisplayName] = React.useState(suggestedName);
  const [username, setUsername] = React.useState(suggestedHandle);
  const [bio, setBio] = React.useState(existingProfile?.bio || '');
  const [location, setLocation] = React.useState(existingProfile?.location || '');
  const [website, setWebsite] = React.useState(existingProfile?.website || '');
  const [avatarUrl, setAvatarUrl] = React.useState(existingProfile?.avatarUrl || '');
  const [coverUrl, setCoverUrl] = React.useState(existingProfile?.coverUrl || '');
  const [interests, setInterests] = React.useState<string[]>(existingProfile?.interests || []);
  const [customInterest, setCustomInterest] = React.useState('');
  const [dob, setDob] = React.useState(existingPrivate?.dob || '');
  const [showDob, setShowDob] = React.useState(existingPrivate?.showDob || false);
  const [isPrivate, setIsPrivate] = React.useState(existingProfile?.isPrivate || false);

  const [usernameStatus, setUsernameStatus] = React.useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [uploadingCover, setUploadingCover] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    const normalized = normalizeUsername(username);
    if (!normalized) {
      setUsernameStatus('idle');
      return;
    }
    if (!isValidUsername(normalized)) {
      setUsernameStatus('invalid');
      return;
    }
    if (existingProfile && normalized === existingProfile.username) {
      setUsernameStatus('available');
      return;
    }
    setUsernameStatus('checking');
    const timer = setTimeout(() => {
      void checkUsernameAvailable(normalized)
        .then((avail) => setUsernameStatus(avail ? 'available' : 'taken'))
        .catch(() => setUsernameStatus('idle'));
    }, 300);
    return () => clearTimeout(timer);
  }, [username, existingProfile]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingAvatar(true);
    try {
      const res = await uploadOrbitMedia(file);
      if (res.mediaType !== 'image') {
        throw new Error('Please choose an image file for your profile picture.');
      }
      setAvatarUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload profile photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingCover(true);
    try {
      const res = await uploadOrbitMedia(file);
      if (res.mediaType !== 'image') {
        throw new Error('Please choose an image file for your cover photo.');
      }
      setCoverUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload cover photo.');
    } finally {
      setUploadingCover(false);
    }
  };

  const toggleInterest = (topic: string) => {
    setInterests((prev) => {
      if (prev.includes(topic)) return prev.filter((item) => item !== topic);
      if (prev.length >= VALIDATION_LIMITS.INTERESTS_MAX) return prev;
      return [...prev, topic];
    });
  };

  const handleAddCustomInterest = () => {
    const clean = customInterest.trim().slice(0, VALIDATION_LIMITS.INTEREST_LEN_MAX);
    if (!clean) return;
    if (!interests.includes(clean) && interests.length < VALIDATION_LIMITS.INTERESTS_MAX) {
      setInterests((prev) => [...prev, clean]);
    }
    setCustomInterest('');
  };

  const handleSave = async (skipOptional = false) => {
    setError('');
    const cleanUsername = normalizeUsername(username);
    const cleanDisplayName = displayName.trim();

    if (!cleanDisplayName) {
      setError('Display name is required.');
      return;
    }
    if (!isValidUsername(cleanUsername)) {
      setError('Choose a valid username (3–30 lowercase letters, numbers, or underscores).');
      return;
    }

    setSaving(true);
    try {
      if (existingProfile) {
        await updateUserProfile(
          existingProfile,
          {
            displayName: cleanDisplayName,
            username: cleanUsername,
            bio: skipOptional ? existingProfile.bio : bio,
            location: skipOptional ? existingProfile.location : location,
            website: skipOptional ? existingProfile.website : website,
            avatarUrl: skipOptional ? existingProfile.avatarUrl : avatarUrl,
            coverUrl: skipOptional ? existingProfile.coverUrl : coverUrl,
            interests: skipOptional ? existingProfile.interests : interests,
            isPrivate,
            profileCompleted: !skipOptional,
          },
          {
            dob: skipOptional ? existingPrivate?.dob || '' : dob,
            showDob: skipOptional ? existingPrivate?.showDob || false : showDob,
            allowMessagesFrom: existingPrivate?.allowMessagesFrom || 'everyone',
          }
        );
      } else {
        await claimUsernameAndCreateProfile({
          uid: authUser.uid,
          email: authUser.email || '',
          displayName: cleanDisplayName,
          username: cleanUsername,
          bio: skipOptional ? '' : bio,
          location: skipOptional ? '' : location,
          website: skipOptional ? '' : website,
          avatarUrl: skipOptional ? '' : avatarUrl,
          coverUrl: skipOptional ? '' : coverUrl,
          interests: skipOptional ? [] : interests,
          dob: skipOptional ? '' : dob,
          showDob: skipOptional ? false : showDob,
          profileCompleted: !skipOptional,
        });
      }
      localStorage.removeItem(`orbit_pending_reg_${authUser.uid}`);
      sessionStorage.removeItem(`orbit_pending_reg_${authUser.uid}`);
      await onComplete();
    } catch (err) {
      setError(formatReadableError(err, 'Could not save profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={isEditingExisting ? '' : 'min-h-screen bg-[#09090D] text-[#F8F8FA] py-8 px-4 sm:px-6 lg:px-8'}>
      <div className="max-w-5xl mx-auto">
        {!isEditingExisting && (
          <div className="flex items-center justify-between mb-6">
            <OrbitWordmark size="md" showSwoosh />
            <button
              type="button"
              disabled={saving || !isValidUsername(normalizeUsername(username)) || !displayName.trim()}
              onClick={() => void handleSave(true)}
              className="text-sm font-medium text-[#9A98A8] hover:text-white disabled:opacity-50"
            >
              Skip optional steps
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form */}
          <div className="lg:col-span-7 bg-[#13131A] border border-white/[0.08] rounded-2xl p-6 sm:p-8">
            <h1 className="font-display text-2xl font-bold text-[#F8F8FA]">
              {isEditingExisting ? 'Edit your profile' : 'Complete your ORBIT profile'}
            </h1>
            <p className="mt-1 text-sm text-[#9A98A8]">
              Introduce yourself to the people and communities you connect with.
            </p>

            {error && (
              <div className="mt-4 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-300">
                {error}
              </div>
            )}

            <div className="mt-6 space-y-5">
              {/* Cover & Avatar Upload */}
              <div>
                <label className="block text-xs font-medium text-[#C6C4D2] mb-2">
                  Cover &amp; profile photograph
                </label>
                <div className="relative h-32 rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[#231426] via-[#1B1324] to-[#13131A] overflow-hidden">
                  {coverUrl ? (
                    <img
                      src={resolveMediaUrl(coverUrl)}
                      alt="Profile cover"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#9A98A8]">
                      No cover photograph selected
                    </div>
                  )}
                  <label className="absolute right-3 bottom-3 px-3 py-1.5 rounded-xl bg-[#16161F]/90 border border-white/[0.1] text-xs font-medium text-[#F8F8FA] hover:bg-[#1E1E2A] inline-flex items-center gap-1.5 cursor-pointer">
                    {uploadingCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                    {coverUrl ? 'Change cover' : 'Upload cover'}
                    <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
                  </label>
                </div>

                <div className="flex items-center gap-4 mt-4">
                  <OrbitAvatar src={avatarUrl} name={displayName} size="lg" />
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3.5 py-2 rounded-xl border border-white/[0.08] bg-[#16161F] hover:bg-[#1E1E2A] text-xs font-medium text-[#F8F8FA] inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                      {uploadingAvatar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                      {avatarUrl ? 'Change photo' : 'Upload photo'}
                      <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                    </label>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl('')}
                        className="px-3 py-2 text-xs text-[#9A98A8] hover:text-red-400"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4">
                  <p className="text-xs font-medium text-[#C6C4D2] mb-2">Or choose avatar by vibe / personality</p>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                    {[
                      { label: 'Cosmic Explorer', url: 'https://api.dicebear.com/7.x/bottts/svg?seed=cosmic' },
                      { label: 'Cyber Neon', url: 'https://api.dicebear.com/7.x/bottts/svg?seed=neon' },
                      { label: 'Stellar Vibe', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=orbit' },
                      { label: 'Orbital Dreamer', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=stellar' },
                      { label: 'Neon Voyager', url: 'https://api.dicebear.com/7.x/bottts/svg?seed=voyager' },
                      { label: 'Galaxy Star', url: 'https://api.dicebear.com/7.x/shapes/svg?seed=galaxy' },
                      { label: 'Nova Spirit', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=nova' },
                      { label: 'Eclipse Sage', url: 'https://api.dicebear.com/7.x/bottts/svg?seed=eclipse' },
                    ].map((item) => {
                      const selected = avatarUrl === item.url;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => setAvatarUrl(item.url)}
                          title={item.label}
                          className={`relative rounded-xl overflow-hidden border p-1 aspect-square transition-all ${
                            selected
                              ? 'border-[#F43F8E] ring-2 ring-[#F43F8E]/50 bg-[#F43F8E]/15 scale-105'
                              : 'border-white/[0.08] bg-[#16161F] hover:border-[#F43F8E]/50'
                          }`}
                        >
                          <img src={item.url} alt={item.label} className="w-full h-full object-cover rounded-lg" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="setup-display-name" className="block text-xs font-medium text-[#C6C4D2] mb-1.5">
                    Display name
                  </label>
                  <input
                    id="setup-display-name"
                    type="text"
                    maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-[#16161F] text-sm text-[#F8F8FA] placeholder:text-[#7D7B8E] focus:bg-[#1B1B26] focus:border-[#F43F8E] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="setup-username" className="block text-xs font-medium text-[#C6C4D2] mb-1.5">
                    Username
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#7D7B8E]">@</span>
                    <input
                      id="setup-username"
                      type="text"
                      maxLength={VALIDATION_LIMITS.USERNAME_MAX}
                      value={username}
                      onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                      placeholder="username"
                      className="w-full pl-8 pr-8 py-2.5 rounded-xl border border-white/[0.08] bg-[#16161F] text-sm text-[#F8F8FA] placeholder:text-[#7D7B8E] focus:bg-[#1B1B26] focus:border-[#F43F8E] focus:outline-none"
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      {usernameStatus === 'checking' && <Loader2 className="w-4 h-4 animate-spin text-[#9A98A8]" />}
                      {usernameStatus === 'available' && <Check className="w-4 h-4 text-emerald-400" />}
                      {(usernameStatus === 'taken' || usernameStatus === 'invalid') && <X className="w-4 h-4 text-red-400" />}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="setup-bio" className="block text-xs font-medium text-[#C6C4D2]">
                    Biography
                  </label>
                  <span className="text-[11px] text-[#9A98A8] tabular-nums">
                    {bio.length}/{VALIDATION_LIMITS.BIO_MAX}
                  </span>
                </div>
                <textarea
                  id="setup-bio"
                  rows={3}
                  maxLength={VALIDATION_LIMITS.BIO_MAX}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share what you care about, what you create, or what brings you to ORBIT."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-[#16161F] text-sm text-[#F8F8FA] placeholder:text-[#7D7B8E] focus:bg-[#1B1B26] focus:border-[#F43F8E] focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="setup-location" className="block text-xs font-medium text-[#C6C4D2] mb-1.5">
                    Location (optional)
                  </label>
                  <input
                    id="setup-location"
                    type="text"
                    maxLength={VALIDATION_LIMITS.LOCATION_MAX}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="City, Country"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-[#16161F] text-sm text-[#F8F8FA] placeholder:text-[#7D7B8E] focus:bg-[#1B1B26] focus:border-[#F43F8E] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="setup-website" className="block text-xs font-medium text-[#C6C4D2] mb-1.5">
                    Website (optional)
                  </label>
                  <input
                    id="setup-website"
                    type="text"
                    maxLength={VALIDATION_LIMITS.WEBSITE_MAX}
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://yoursite.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-[#16161F] text-sm text-[#F8F8FA] placeholder:text-[#7D7B8E] focus:bg-[#1B1B26] focus:border-[#F43F8E] focus:outline-none"
                  />
                </div>
              </div>

              {/* Interests */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-medium text-[#C6C4D2]">
                    Interests ({interests.length}/{VALIDATION_LIMITS.INTERESTS_MAX})
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  {CURATED_INTERESTS.map((topic) => {
                    const selected = interests.includes(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => toggleInterest(topic)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                          selected
                            ? 'bg-[#F43F8E]/20 border-[#F43F8E] text-[#FF7EB6]'
                            : 'bg-[#16161F] border-white/[0.08] text-[#9A98A8] hover:text-white hover:bg-[#1E1E2A]'
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    maxLength={VALIDATION_LIMITS.INTEREST_LEN_MAX}
                    value={customInterest}
                    onChange={(e) => setCustomInterest(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomInterest();
                      }
                    }}
                    placeholder="Add custom interest..."
                    className="flex-1 px-3 py-2 rounded-xl border border-white/[0.08] bg-[#16161F] text-xs text-[#F8F8FA] placeholder:text-[#7D7B8E] focus:bg-[#1B1B26] focus:border-[#F43F8E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomInterest}
                    className="px-3.5 py-2 rounded-xl border border-white/[0.08] bg-[#16161F] hover:bg-[#1E1E2A] text-xs font-medium text-[#F8F8FA] inline-flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>

              {/* Date of birth with privacy control */}
              <div className="pt-4 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label htmlFor="setup-dob" className="block text-xs font-medium text-[#C6C4D2] mb-1.5">
                    Date of birth (optional, private by default)
                  </label>
                  <input
                    id="setup-dob"
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-white/[0.08] bg-[#16161F] text-sm text-[#F8F8FA] focus:bg-[#1B1B26] focus:border-[#F43F8E] focus:outline-none"
                  />
                </div>
                <label className="flex items-center gap-2.5 text-xs text-[#9A98A8] pb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                    className="rounded border-white/[0.1] accent-[#F43F8E]"
                  />
                  Private account (only followers see private posts)
                </label>
              </div>
            </div>

            <div className="mt-7 flex items-center justify-end gap-3 pt-5 border-t border-white/[0.08]">
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-4 py-2.5 rounded-xl border border-white/[0.08] bg-[#16161F] text-sm font-medium text-[#E5E4EE] hover:bg-[#1E1E2A]"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(false)}
                className="px-5 py-2.5 rounded-xl orbit-gradient-btn text-white text-sm font-medium inline-flex items-center gap-2 transition-all disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {isEditingExisting ? 'Save changes' : 'Save & enter ORBIT'}
              </button>
            </div>
          </div>

          {/* Right Live Profile Preview */}
          <div className="lg:col-span-5 bg-[#13131A] border border-white/[0.08] rounded-2xl overflow-hidden sticky top-6">
            <div className="px-5 py-3 border-b border-white/[0.08] bg-[#16161F]">
              <p className="text-xs font-medium text-[#9A98A8]">Live profile preview</p>
            </div>
            <div className="h-28 bg-gradient-to-br from-[#2B1228] via-[#1B1224] to-[#13131A] relative">
              {coverUrl && (
                <img
                  src={resolveMediaUrl(coverUrl)}
                  alt="Cover preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="px-5 pb-6">
              <div className="-mt-9 mb-3">
                <OrbitAvatar src={avatarUrl} name={displayName} size="lg" />
              </div>
              <h2 className="font-display text-lg font-bold text-[#F8F8FA] truncate">
                {displayName.trim() || 'Your Display Name'}
              </h2>
              <p className="text-sm text-[#9A98A8]">
                @{normalizeUsername(username) || 'username'}
              </p>
              <p className="mt-3 text-sm text-[#E5E4EE] leading-relaxed whitespace-pre-wrap">
                {bio.trim() || 'Your biography will appear here once you add it.'}
              </p>
              {(location.trim() || website.trim()) && (
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#9A98A8]">
                  {location.trim() && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {location.trim()}
                    </span>
                  )}
                  {website.trim() && (
                    <span className="inline-flex items-center gap-1 text-[#FF7EB6]">
                      <Globe className="w-3.5 h-3.5" />
                      {website.trim()}
                    </span>
                  )}
                </div>
              )}
              {interests.length > 0 && (
                <div className="mt-4 pt-4 border-t border-white/[0.08]">
                  <p className="text-xs font-medium text-[#9A98A8] mb-1.5">Interests</p>
                  <p className="text-xs text-[#F8F8FA] leading-relaxed">
                    {interests.join(' · ')}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
