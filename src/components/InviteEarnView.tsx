import React from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Gift,
  Link2,
  Lock,
  MessageCircle,
  MousePointerClick,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  deleteReferralInvite,
  fetchAnonymousVisitCount,
  fetchMyAttribution,
  recordReferralInvite,
  subscribeMonthlyLeaderboard,
  subscribeReferralDashboard,
} from '../lib/referralApi';
import {
  buildPersonalizedInviteMessage,
  buildShareTargetUrl,
  formatMonthLabel,
  getCurrentMonthKey,
  getNextMilestone,
  getReferralShareUrl,
  REFERRAL_MILESTONES,
} from '../lib/referralConfig';
import { formatRelativeTime } from '../lib/validation';
import type {
  ReferralChannel,
  ReferralCodeDoc,
  ReferralInviteRecord,
  ReferralRecord,
  ReferralRewardRecord,
  UserPublic,
} from '../types/orbit';
import { OrbitAvatar } from './OrbitBrand';
import { HighestReferralBadge, ReferralMilestoneIcon, hasExclusiveFrame } from './ReferralBadges';

interface InviteEarnViewProps {
  profile: UserPublic | null;
  isGuest?: boolean;
  onRequireAuth?: (action: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenThemeStudio?: () => void;
}

type ActivityTab = 'referrals' | 'invites' | 'rewards';

export function InviteEarnView({
  profile,
  isGuest = false,
  onRequireAuth,
  onOpenProfile,
  onOpenThemeStudio,
}: InviteEarnViewProps) {
  const [codeDoc, setCodeDoc] = React.useState<ReferralCodeDoc | null>(null);
  const [anonVisits, setAnonVisits] = React.useState(0);
  const [referrals, setReferrals] = React.useState<ReferralRecord[]>([]);
  const [invites, setInvites] = React.useState<ReferralInviteRecord[]>([]);
  const [rewards, setRewards] = React.useState<ReferralRewardRecord[]>([]);
  const [leaderboard, setLeaderboard] = React.useState<ReferralCodeDoc[]>([]);
  const [myAttribution, setMyAttribution] = React.useState<ReferralRecord | null>(null);
  const [loading, setLoading] = React.useState(!isGuest);
  const [error, setError] = React.useState('');

  const [activityTab, setActivityTab] = React.useState<ActivityTab>('referrals');
  const [customNote, setCustomNote] = React.useState('');
  const [friendHint, setFriendHint] = React.useState('');
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [copiedLink, setCopiedLink] = React.useState(false);
  const [toast, setToast] = React.useState<string | null>(null);
  const [sharingBusy, setSharingBusy] = React.useState<ReferralChannel | null>(null);

  const monthKey = getCurrentMonthKey();

  const showToast = (text: string) => {
    setToast(text);
    window.setTimeout(() => {
      setToast((curr) => (curr === text ? null : curr));
    }, 3200);
  };

  // Subscribe to monthly leaderboard (available even for guests to preview)
  React.useEffect(() => {
    return subscribeMonthlyLeaderboard(monthKey, setLeaderboard);
  }, [monthKey]);

  // Subscribe to live user referral dashboard
  React.useEffect(() => {
    if (isGuest || !profile) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const unsub = subscribeReferralDashboard(profile.uid, profile, {
      onCodeUpdate: (docData) => {
        setCodeDoc(docData);
        setLoading(false);
      },
      onReferralsUpdate: setReferrals,
      onInvitesUpdate: setInvites,
      onRewardsUpdate: setRewards,
      onError: (err) => {
        setError(err.message || 'Could not load referral statistics.');
        setLoading(false);
      },
    });
    void fetchMyAttribution(profile.uid).then(setMyAttribution);
    return unsub;
  }, [isGuest, profile]);

  // Fetch anonymous pre-auth link click count from server
  React.useEffect(() => {
    if (!codeDoc?.code) return;
    let active = true;
    const refresh = () => {
      void fetchAnonymousVisitCount(codeDoc.code).then((cnt) => {
        if (active) setAnonVisits(cnt);
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [codeDoc?.code]);

  const code = codeDoc?.code || '';
  const referralUrl = code ? getReferralShareUrl(code) : '';
  const inviteMessage =
    code && profile ? buildPersonalizedInviteMessage(profile.displayName || profile.username, code, customNote) : '';

  const totalVisits = (codeDoc?.visitsCount || 0) + anonVisits;
  const totalInvitesSent = codeDoc?.invitesSentCount || 0;
  const totalRegistrations = codeDoc?.totalReferrals || 0;
  const verifiedReferrals = codeDoc?.verifiedReferrals || 0;
  const pendingInvitesCount = invites.filter((i) => i.status === 'pending').length;
  const unlockedKeys = codeDoc?.unlockedRewards || [];
  const unlockedCount = unlockedKeys.length;
  const { next, progressPercent, remaining } = getNextMilestone(verifiedReferrals);

  const myLeaderboardIndex = profile
    ? leaderboard.findIndex((entry) => entry.uid === profile.uid)
    : -1;
  const myMonthlyScore = codeDoc?.monthKey === monthKey ? codeDoc.monthlyVerifiedReferrals : 0;

  const copyText = async (value: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = value;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
        return true;
      } catch {
        return false;
      }
    }
  };

  const handleCopyCode = async () => {
    if (!code) return;
    const ok = await copyText(code);
    if (ok) {
      setCopiedCode(true);
      showToast('Referral code copied!');
      window.setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleShare = async (channel: ReferralChannel) => {
    if (!profile || !code || !referralUrl) return;
    setSharingBusy(channel);
    try {
      if (channel === 'copy_link') {
        const ok = await copyText(referralUrl);
        if (ok) {
          setCopiedLink(true);
          showToast('Invite link copied to clipboard!');
          window.setTimeout(() => setCopiedLink(false), 2000);
        }
      } else if (channel === 'instagram') {
        await copyText(inviteMessage);
        showToast('Invite message copied! Paste it into your Instagram DM or Story.');
      } else if (channel === 'native_share') {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          await navigator.share({
            title: 'Join me on ORBIT',
            text: inviteMessage,
            url: referralUrl,
          });
          showToast('Invite shared!');
        } else {
          await copyText(inviteMessage);
          showToast('Invite message & link copied for sharing.');
        }
      } else if (channel === 'direct_invite') {
        await copyText(inviteMessage);
        showToast(
          friendHint.trim()
            ? `Invite logged for "${friendHint.trim()}" & message copied!`
            : 'Invite logged & message copied!'
        );
      } else {
        const targetUrl = buildShareTargetUrl(channel, inviteMessage, referralUrl);
        if (targetUrl) {
          const anchor = document.createElement('a');
          anchor.href = targetUrl;
          anchor.target = '_blank';
          anchor.rel = 'noopener noreferrer';
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
          showToast(`Opening ${channel.charAt(0).toUpperCase() + channel.slice(1)} share...`);
        }
      }

      await recordReferralInvite(profile, code, channel, channel === 'direct_invite' ? friendHint : '');
      if (channel === 'direct_invite') {
        setFriendHint('');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        // User dismissed native share sheet
      } else {
        showToast('Invite message copied! Share it with your friends.');
      }
    } finally {
      setSharingBusy(null);
    }
  };

  if (isGuest || !profile) {
    return (
      <div className="space-y-6 pb-8">
        <div className="relative overflow-hidden rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full opacity-25 blur-3xl"
            style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
          />
          <div className="relative z-10 max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
              <Gift className="w-4 h-4" />
              Invite &amp; Earn
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              Invite friends. Unlock exclusive badges, frames, and themes.
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Sign in or create an ORBIT account to get your unique referral link, climb the monthly leaderboard, and automatically earn rewards as friends join and verify.
            </p>
            <button
              type="button"
              onClick={() => onRequireAuth?.('access your referral link and earn rewards')}
              className="px-5 py-2.5 rounded-xl orbit-gradient-btn text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              Sign in / Create Account
            </button>
          </div>
        </div>

        {/* Reward Preview Grid */}
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Milestone Rewards</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {REFERRAL_MILESTONES.map((milestone) => (
              <div
                key={milestone.key}
                className={`rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] bg-gradient-to-br ${milestone.gradient} p-4 space-y-2.5`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className={`w-10 h-10 rounded-xl bg-[var(--bg-primary)]/70 border border-[var(--border-color)] flex items-center justify-center ${milestone.accentText}`}>
                    <ReferralMilestoneIcon icon={milestone.badgeIcon} className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold tabular-nums text-[var(--text-secondary)]">
                    {milestone.threshold} invite{milestone.threshold === 1 ? '' : 's'}
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">{milestone.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">{milestone.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Leaderboard Preview */}
        {leaderboard.length > 0 && (
          <LeaderboardSection
            leaderboard={leaderboard}
            monthKey={monthKey}
            currentUid=""
            myRank={-1}
            myMonthlyScore={0}
            onOpenProfile={onOpenProfile}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Toast banner */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-primary)] shadow-2xl inline-flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          {toast}
        </div>
      )}

      {/* Hero Header + Unique Referral Code / Link */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full opacity-20 blur-3xl"
          style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
        />
        <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-6 items-center">
          <div className="xl:col-span-6 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
              <Gift className="w-4 h-4" />
              Invite &amp; Earn
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight leading-tight">
              Grow your circle. Unlock exclusive ORBIT rewards.
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-xl leading-relaxed">
              Share your personal link with friends. Every verified signup counts toward glowing profile badges, animated frames, VIP decorations, and the exclusive Celestial Crown theme.
            </p>
            {myAttribution && (
              <p className="text-xs text-[var(--text-secondary)] inline-flex items-center gap-1.5 pt-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                You joined using invite code{' '}
                <span className="font-mono font-semibold text-[var(--text-primary)]">{myAttribution.code}</span>.
              </p>
            )}
          </div>

          <div className="xl:col-span-6 space-y-3">
            {/* Code Box */}
            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-primary)]/75 backdrop-blur p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                    Your Unique Referral Code
                  </p>
                  <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold tracking-[0.14em] text-[var(--text-primary)] tabular-nums">
                    {loading && !code ? '••••••••' : code || '—'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!code}
                  onClick={() => void handleCopyCode()}
                  className="px-4 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] hover:bg-[var(--hover-background)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copied Code' : 'Copy Code'}
                </button>
              </div>

              <div className="pt-3 border-t border-[var(--border-color)] space-y-1.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  Your Invitation Link
                </p>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] text-xs text-[var(--text-primary)] font-mono truncate flex items-center gap-2">
                    <Link2 className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                    <span className="truncate">{referralUrl || 'Generating link...'}</span>
                  </div>
                  <button
                    type="button"
                    disabled={!referralUrl || sharingBusy === 'copy_link'}
                    onClick={() => void handleShare('copy_link')}
                    className="px-4 py-2.5 rounded-xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? 'Copied!' : 'Copy Link'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Statistics Row */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard icon={Send} label="Invitations Sent" value={totalInvitesSent} />
        <StatCard icon={MousePointerClick} label="Link Visits" value={totalVisits} />
        <StatCard icon={UserPlus} label="Registrations" value={totalRegistrations} />
        <StatCard icon={CheckCircle2} label="Verified Referrals" value={verifiedReferrals} highlight />
        <StatCard icon={Clock} label="Pending Invites" value={pendingInvitesCount} />
        <StatCard
          icon={Award}
          label="Rewards Unlocked"
          value={`${unlockedCount}/${REFERRAL_MILESTONES.length}`}
        />
      </section>

      {/* Progress Toward Next Reward */}
      <section className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Achievement Progress
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {next
                ? `${remaining} more verified referral${remaining === 1 ? '' : 's'} to unlock ${next.title}`
                : 'Incredible! You unlocked every referral reward milestone on ORBIT.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-sm font-bold tabular-nums text-[var(--accent-primary)]">
              {progressPercent}%
            </span>
            {next && (
              <span className="text-xs tabular-nums text-[var(--text-secondary)]">
                ({verifiedReferrals} / {next.threshold})
              </span>
            )}
          </div>
        </div>

        <div className="relative h-3.5 w-full rounded-full bg-[var(--bg-secondary)] border border-[var(--border-color)] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-700 ease-out"
            style={{
              width: `${progressPercent}%`,
              background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
              boxShadow: '0 0 18px var(--accent-primary)',
            }}
          />
        </div>

        {/* All 6 Milestone Gradient Reward Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-2">
          {REFERRAL_MILESTONES.map((milestone) => {
            const unlocked = unlockedKeys.includes(milestone.key) || verifiedReferrals >= milestone.threshold;
            const localPct = Math.min(100, Math.round((verifiedReferrals / milestone.threshold) * 100));
            return (
              <article
                key={milestone.key}
                className={`relative rounded-2xl border p-4 flex flex-col gap-3 transition-all duration-300 ${
                  unlocked
                    ? `border-[var(--accent-primary)]/50 bg-[var(--bg-primary)] bg-gradient-to-br ${milestone.gradient}`
                    : 'border-[var(--border-color)] bg-[var(--bg-primary)]/50 opacity-90'
                }`}
                style={unlocked ? { boxShadow: `0 10px 30px -14px ${milestone.glowColor}` } : undefined}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 transition-transform ${
                      unlocked
                        ? `border-white/20 bg-black/25 ${milestone.accentText}`
                        : 'border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <ReferralMilestoneIcon icon={milestone.badgeIcon} className="w-5 h-5" />
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold tabular-nums text-[var(--text-primary)]">
                      {milestone.threshold} invite{milestone.threshold === 1 ? '' : 's'}
                    </span>
                    <p
                      className={`text-[11px] font-semibold mt-0.5 inline-flex items-center justify-end gap-1 ${
                        unlocked ? 'text-emerald-400' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {unlocked ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          Unlocked
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" />
                          Locked
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex-1">
                  <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                    {milestone.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    {milestone.description}
                  </p>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="h-1.5 w-full rounded-full bg-[var(--bg-secondary)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${localPct}%`,
                        background: unlocked
                          ? '#34D399'
                          : 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                    <span>
                      {Math.min(verifiedReferrals, milestone.threshold)} / {milestone.threshold} verified
                    </span>
                    {unlocked && milestone.key === 'exclusive_theme' && onOpenThemeStudio && (
                      <button
                        type="button"
                        onClick={onOpenThemeStudio}
                        className="font-semibold text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1"
                      >
                        Open Theme Studio
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Sharing Center */}
      <section className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Share Your Invite
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Personalize your note and invite friends directly through your favorite apps.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            <label htmlFor="invite-custom-note" className="block text-xs font-medium text-[var(--text-primary)]">
              Custom personal note <span className="text-[var(--text-secondary)] font-normal">(optional)</span>
            </label>
            <textarea
              id="invite-custom-note"
              rows={2}
              maxLength={220}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Come join my circle on ORBIT — we're hosting MAFIAnight later!"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none resize-none"
            />
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)]/60 p-3 text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
              {inviteMessage || 'Generating your invite message...'}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <p className="text-xs font-medium text-[var(--text-primary)]">Quick share channels</p>
            <div className="grid grid-cols-2 gap-2.5">
              <ShareButton
                label="WhatsApp"
                className="bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border-emerald-500/30"
                disabled={!code || sharingBusy !== null}
                onClick={() => void handleShare('whatsapp')}
                icon={<MessageCircle className="w-4 h-4" />}
              />
              <ShareButton
                label="Instagram"
                className="bg-fuchsia-500/15 hover:bg-fuchsia-500/25 text-fuchsia-400 border-fuchsia-500/30"
                disabled={!code || sharingBusy !== null}
                onClick={() => void handleShare('instagram')}
                icon={<Sparkles className="w-4 h-4" />}
              />
              <ShareButton
                label="Telegram"
                className="bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 border-sky-500/30"
                disabled={!code || sharingBusy !== null}
                onClick={() => void handleShare('telegram')}
                icon={<Send className="w-4 h-4" />}
              />
              <ShareButton
                label="Facebook"
                className="bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 border-blue-500/30"
                disabled={!code || sharingBusy !== null}
                onClick={() => void handleShare('facebook')}
                icon={<Users className="w-4 h-4" />}
              />
              <ShareButton
                label={copiedLink ? 'Link Copied' : 'Copy Link'}
                className="bg-[var(--bg-secondary)] hover:bg-[var(--hover-background)] text-[var(--text-primary)] border-[var(--border-color)]"
                disabled={!code || sharingBusy !== null}
                onClick={() => void handleShare('copy_link')}
                icon={copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              />
              <ShareButton
                label="Device Share"
                className="bg-[var(--accent-primary)]/15 hover:bg-[var(--accent-primary)]/25 text-[var(--accent-primary)] border-[var(--accent-primary)]/35"
                disabled={!code || sharingBusy !== null}
                onClick={() => void handleShare('native_share')}
                icon={<Share2 className="w-4 h-4" />}
              />
            </div>

            <div className="pt-2 border-t border-[var(--border-color)] space-y-2">
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                Log a personal invite to track as pending
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={80}
                  value={friendHint}
                  onChange={(e) => setFriendHint(e.target.value)}
                  placeholder="Friend's name or @handle"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!code || sharingBusy !== null}
                  onClick={() => void handleShare('direct_invite')}
                  className="px-3.5 py-2 rounded-xl orbit-gradient-btn text-white text-xs font-semibold shrink-0 disabled:opacity-50"
                >
                  Track
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Referral Tracking Tabs + Monthly Leaderboard */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Tracking Panel */}
        <section className="xl:col-span-7 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-hidden flex flex-col">
          <div className="p-4 sm:p-5 border-b border-[var(--border-color)] flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Referral Activity
            </h2>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)]">
              {(
                [
                  { id: 'referrals', label: `Referrals (${referrals.length})` },
                  { id: 'invites', label: `Pending (${pendingInvitesCount})` },
                  { id: 'rewards', label: `Rewards (${unlockedCount})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActivityTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    activityTab === t.id
                      ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 sm:p-5 flex-1">
            {activityTab === 'referrals' && (
              referrals.length === 0 ? (
                <EmptyMini
                  icon={Users}
                  title="No referrals yet"
                  description="Share your invite link above. When friends verify their accounts, they appear here in real time."
                />
              ) : (
                <ul className="divide-y divide-[var(--border-color)]">
                  {referrals.map((ref) => (
                    <li key={ref.refereeUid} className="py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(ref.refereeUid)}
                        className="flex items-center gap-3 min-w-0 text-left group"
                      >
                        <OrbitAvatar
                          src={ref.refereeAvatar}
                          name={ref.refereeDisplayName}
                          size="sm"
                          orbitRing={false}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate group-hover:text-[var(--accent-primary)] transition-colors">
                            {ref.refereeDisplayName}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)] truncate">
                            @{ref.refereeUsername} · {formatRelativeTime(ref.createdAt ? ref.createdAt.toDate() : null)}
                          </p>
                        </div>
                      </button>
                      <span
                        className={`text-xs font-semibold inline-flex items-center gap-1 shrink-0 ${
                          ref.status === 'verified' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {ref.status === 'verified' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verified
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            Pending
                          </>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )
            )}

            {activityTab === 'invites' && (
              invites.length === 0 ? (
                <EmptyMini
                  icon={Send}
                  title="No tracked invitations yet"
                  description="Every share click or logged friend invite is tracked here so you can follow up."
                />
              ) : (
                <ul className="divide-y divide-[var(--border-color)]">
                  {invites.map((inv) => (
                    <li key={inv.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {inv.targetHint ? `Invited ${inv.targetHint}` : `Shared via ${formatChannelLabel(inv.channel)}`}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {formatChannelLabel(inv.channel)} · {formatRelativeTime(inv.createdAt ? inv.createdAt.toDate() : null)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-semibold text-amber-400">
                          {inv.status === 'accepted' ? 'Accepted' : 'Pending'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteReferralInvite(inv.id)}
                          aria-label="Remove invite record"
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )
            )}

            {activityTab === 'rewards' && (
              unlockedKeys.length === 0 ? (
                <EmptyMini
                  icon={Award}
                  title="First reward is 1 invite away"
                  description="Invite a friend who completes signup and email verification to unlock your Starter Badge."
                />
              ) : (
                <ul className="divide-y divide-[var(--border-color)]">
                  {REFERRAL_MILESTONES.filter((m) => unlockedKeys.includes(m.key)).map((m) => {
                    const record = rewards.find((r) => r.rewardKey === m.key);
                    return (
                      <li key={m.key} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${m.gradient} border border-[var(--border-color)] flex items-center justify-center shrink-0 ${m.accentText}`}>
                            <ReferralMilestoneIcon icon={m.badgeIcon} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                              {m.title}
                            </p>
                            <p className="text-xs text-[var(--text-secondary)]">
                              Unlocked at {m.threshold} verified referral{m.threshold === 1 ? '' : 's'}
                              {record?.unlockedAt
                                ? ` · ${formatRelativeTime(record.unlockedAt.toDate())}`
                                : ''}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-emerald-400 shrink-0">Active</span>
                      </li>
                    );
                  })}
                </ul>
              )
            )}
          </div>
        </section>

        {/* Monthly Referral Leaderboard */}
        <div className="xl:col-span-5">
          <LeaderboardSection
            leaderboard={leaderboard}
            monthKey={monthKey}
            currentUid={profile.uid}
            myRank={myLeaderboardIndex >= 0 ? myLeaderboardIndex + 1 : -1}
            myMonthlyScore={myMonthlyScore}
            onOpenProfile={onOpenProfile}
          />
        </div>
      </div>
    </div>
  );
}

function LeaderboardSection({
  leaderboard,
  monthKey,
  currentUid,
  myRank,
  myMonthlyScore,
  onOpenProfile,
}: {
  leaderboard: ReferralCodeDoc[];
  monthKey: string;
  currentUid: string;
  myRank: number;
  myMonthlyScore: number;
  onOpenProfile: (uid: string) => void;
}) {
  return (
    <section className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-[var(--border-color)] flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            Monthly Leaderboard
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {formatMonthLabel(monthKey)} · Verified referrals only
          </p>
        </div>
      </div>

      {currentUid && (
        <div className="mx-4 mt-4 rounded-2xl border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/10 p-3.5 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
              Your Position
            </p>
            <p className="text-sm font-bold text-[var(--text-primary)] mt-0.5 tabular-nums">
              {myRank > 0 ? `#${myRank} this month` : 'Unranked yet'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xl font-bold font-display tabular-nums text-[var(--text-primary)]">
              {myMonthlyScore}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">verified invites</p>
          </div>
        </div>
      )}

      <div className="p-4 sm:p-5">
        {leaderboard.length === 0 ? (
          <EmptyMini
            icon={Trophy}
            title="Claim the #1 spot!"
            description="No verified referrals recorded this month yet. Share your link to lead the board."
          />
        ) : (
          <ol className="space-y-2.5">
            {leaderboard.slice(0, 15).map((entry, idx) => {
              const rank = idx + 1;
              const isMe = entry.uid === currentUid;
              const rankStyle =
                rank === 1
                  ? 'text-amber-300 bg-amber-500/20 border-amber-400/40'
                  : rank === 2
                    ? 'text-slate-200 bg-slate-400/20 border-slate-300/35'
                    : rank === 3
                      ? 'text-orange-300 bg-orange-500/20 border-orange-400/35'
                      : 'text-[var(--text-secondary)] bg-[var(--bg-secondary)] border-[var(--border-color)]';

              return (
                <li
                  key={entry.code}
                  className={`rounded-2xl border p-3 flex items-center justify-between gap-3 transition-colors ${
                    isMe
                      ? 'border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/10'
                      : 'border-[var(--border-color)] bg-[var(--bg-primary)]/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(entry.uid)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <span
                      className={`w-7 h-7 rounded-lg border text-xs font-bold tabular-nums flex items-center justify-center shrink-0 ${rankStyle}`}
                    >
                      {rank}
                    </span>
                    <div
                      className={`rounded-full shrink-0 ${
                        hasExclusiveFrame(entry.unlockedRewards)
                          ? 'p-0.5 bg-gradient-to-tr from-fuchsia-500 via-pink-400 to-amber-300'
                          : ''
                      }`}
                    >
                      <OrbitAvatar
                        src={entry.avatarUrl}
                        name={entry.displayName}
                        size="sm"
                        orbitRing={false}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {entry.displayName}
                        {isMe ? ' (You)' : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span className="text-xs text-[var(--text-secondary)] truncate">
                          @{entry.username}
                        </span>
                        <HighestReferralBadge unlockedRewards={entry.unlockedRewards} compact />
                      </div>
                    </div>
                  </button>
                  <div className="text-right shrink-0">
                    <p className="text-base font-bold font-display tabular-nums text-[var(--text-primary)]">
                      {entry.monthlyVerifiedReferrals}
                    </p>
                    <p className="text-[10px] text-[var(--text-secondary)]">invites</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  highlight = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 space-y-2 ${
        highlight
          ? 'border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/10'
          : 'border-[var(--border-color)] bg-[var(--bg-card)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <Icon className={`w-4 h-4 ${highlight ? 'text-[var(--accent-primary)]' : 'text-[var(--text-secondary)]'}`} />
      </div>
      <div>
        <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums leading-none">
          {value}
        </p>
        <p className="text-[11px] text-[var(--text-secondary)] mt-1.5">{label}</p>
      </div>
    </div>
  );
}

function ShareButton({
  label,
  icon,
  className,
  disabled,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  className: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 ${className}`}
    >
      {icon}
      {label}
    </button>
  );
}

function EmptyMini({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <div className="py-10 px-4 text-center space-y-2">
      <div className="w-10 h-10 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)] flex items-center justify-center mx-auto text-[var(--text-secondary)]">
        <Icon className="w-5 h-5" />
      </div>
      <p className="text-sm font-semibold text-[var(--text-primary)]">{title}</p>
      <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
        {description}
      </p>
    </div>
  );
}

function formatChannelLabel(channel: ReferralChannel): string {
  switch (channel) {
    case 'whatsapp':
      return 'WhatsApp';
    case 'instagram':
      return 'Instagram';
    case 'telegram':
      return 'Telegram';
    case 'facebook':
      return 'Facebook';
    case 'copy_link':
      return 'Copied Link';
    case 'native_share':
      return 'Device Share';
    case 'direct_invite':
      return 'Direct Invite';
  }
}
