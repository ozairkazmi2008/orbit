import React from 'react';
import { Crown, Frame, Gem, Palette, Sparkles, Trophy } from 'lucide-react';
import {
  getHighestBadge,
  REFERRAL_MILESTONES,
  type ReferralMilestoneDefinition,
} from '../lib/referralConfig';
import type { ReferralRewardKey } from '../types/orbit';

export function ReferralMilestoneIcon({
  icon,
  className = 'w-4 h-4',
}: {
  icon: ReferralMilestoneDefinition['badgeIcon'];
  className?: string;
}) {
  switch (icon) {
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'frame':
      return <Frame className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'gem':
      return <Gem className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
  }
}

export function ReferralBadgePill({
  rewardKey,
  compact = false,
}: {
  rewardKey: ReferralRewardKey;
  compact?: boolean;
}) {
  const def = REFERRAL_MILESTONES.find((m) => m.key === rewardKey);
  if (!def) return null;

  return (
    <span
      title={`${def.title} (${def.threshold} verified referral${def.threshold === 1 ? '' : 's'})`}
      className={`inline-flex items-center gap-1 rounded-md border border-[var(--border-color)] bg-gradient-to-r ${def.gradient} ${def.accentText} font-semibold whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      }`}
      style={{ boxShadow: `0 0 12px -4px ${def.glowColor}` }}
    >
      <ReferralMilestoneIcon icon={def.badgeIcon} className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      {compact ? def.shortLabel : def.title}
    </span>
  );
}

export function HighestReferralBadge({
  unlockedRewards,
  compact = true,
}: {
  unlockedRewards: ReferralRewardKey[] | undefined;
  compact?: boolean;
}) {
  const highest = getHighestBadge(unlockedRewards);
  if (!highest) return null;
  return <ReferralBadgePill rewardKey={highest.key} compact={compact} />;
}

export function ProfileReferralBadgesRow({
  unlockedRewards,
}: {
  unlockedRewards: ReferralRewardKey[] | undefined;
}) {
  if (!unlockedRewards || unlockedRewards.length === 0) return null;
  const badgeKeys: ReferralRewardKey[] = [
    'legendary_ambassador',
    'vip_decoration',
    'golden_creator',
    'exclusive_theme',
    'exclusive_frame',
    'starter_badge',
  ].filter((k) => unlockedRewards.includes(k as ReferralRewardKey)) as ReferralRewardKey[];

  if (badgeKeys.length === 0) return null;

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
      {badgeKeys.map((key) => (
        <ReferralBadgePill key={key} rewardKey={key} compact />
      ))}
    </div>
  );
}

export function hasExclusiveFrame(unlockedRewards: ReferralRewardKey[] | undefined): boolean {
  return Boolean(unlockedRewards?.includes('exclusive_frame'));
}

export function hasVipDecoration(unlockedRewards: ReferralRewardKey[] | undefined): boolean {
  return Boolean(unlockedRewards?.includes('vip_decoration'));
}
