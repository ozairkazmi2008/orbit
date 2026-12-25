import type { Timestamp } from 'firebase/firestore';

export type OrbitView =
  | 'home'
  | 'explore'
  | 'orbit-it'
  | 'circles'
  | 'live'
  | 'messages'
  | 'gaming'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'invite';

export interface UserPublic {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  location: string;
  website: string;
  avatarUrl: string;
  coverUrl: string;
  interests: string[];
  isPrivate: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  profileCompleted: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  dob: string;
  showDob: boolean;
  allowMessagesFrom: 'everyone' | 'following';
  updatedAt: Timestamp | null;
}

export interface Post {
  id: string;
  authorId: string;
  authorUsername: string;
  authorName: string;
  authorAvatar: string;
  content: string;
  mediaUrl: string;
  mediaType: 'none' | 'image' | 'video';
  hashtags: string[];
  communityId: string;
  communityName: string;
  likesCount: number;
  commentsCount: number;
  visibility: 'public' | 'followers' | 'community';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  authorName: string;
  authorAvatar: string;
  content: string;
  parentCommentId: string;
  createdAt: Timestamp | null;
}

export interface Follow {
  followerId: string;
  followingId: string;
  createdAt: Timestamp | null;
}

export interface Story {
  id: string;
  authorId: string;
  authorUsername: string;
  authorName: string;
  authorAvatar: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption: string;
  createdAt: Timestamp | null;
  expiresAt: Timestamp | null;
}

export interface Community {
  id: string;
  name: string;
  slug: string;
  description: string;
  coverUrl: string;
  category: string;
  rules: string;
  ownerId: string;
  isPrivate: boolean;
  membersCount: number;
  postsCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CommunityMember {
  userId: string;
  communityId: string;
  role: 'owner' | 'member';
  status: 'active' | 'pending';
  joinedAt: Timestamp | null;
}

export interface ConversationParticipantMeta {
  displayName: string;
  username: string;
  avatarUrl: string;
}

export type ConversationType = 'direct' | 'group';

export interface Conversation {
  id: string;
  type?: ConversationType;
  participantIds: string[];
  participantMeta: Record<string, ConversationParticipantMeta>;
  lastMessageText: string;
  lastMessageAt: Timestamp | null;
  lastSenderId: string;
  unreadCounts: Record<string, number>;
  groupName?: string;
  groupAvatarUrl?: string;
  groupDescription?: string;
  createdBy?: string;
  adminIds?: string[];
  onlyAdminsCanEditInfo?: boolean;
  onlyAdminsCanMessage?: boolean;
  pinnedMessageId?: string;
  pinnedMessagePreview?: string;
  pinnedBy?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ChatMessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'document'
  | 'voice'
  | 'sticker'
  | 'gif'
  | 'snap';

export type SnapViewMode = 'once' | 'timed_24h';

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  messageType?: ChatMessageType;
  mediaUrl?: string;
  mediaName?: string;
  mediaMimeType?: string;
  mediaSize?: number;
  mediaDurationSec?: number;
  stickerId?: string;
  gifId?: string;
  snapMediaKind?: 'image' | 'video';
  snapFilter?: string;
  snapViewMode?: SnapViewMode;
  snapDurationSec?: number;
  snapOpenedBy?: string[];
  snapOpenedAt?: Timestamp | null;
  snapExpiresAt?: Timestamp | null;
  snapExpired?: boolean;
  snapScreenshotBy?: string[];
  readBy: string[];
  reactions?: Record<string, string[]>;
  replyToId?: string;
  replyToText?: string;
  replyToSenderName?: string;
  isForwarded?: boolean;
  forwardedFromName?: string;
  editedAt?: Timestamp | null;
  createdAt: Timestamp | null;
}

export interface TypingStatus {
  userId: string;
  displayName: string;
  isTyping: boolean;
  updatedAt: Timestamp | null;
}

export interface UserPresence {
  uid: string;
  online: boolean;
  lastSeenAt: Timestamp | null;
}

export type NotificationType =
  | 'follow'
  | 'like'
  | 'comment'
  | 'reply'
  | 'mention'
  | 'community_invite'
  | 'community_request'
  | 'message'
  | 'snap'
  | 'snap_screenshot'
  | 'referral';

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  actorUsername: string;
  actorAvatar: string;
  type: NotificationType;
  targetId: string;
  targetPreview: string;
  read: boolean;
  createdAt: Timestamp | null;
}

export interface Bookmark {
  userId: string;
  postId: string;
  createdAt: Timestamp | null;
}

export interface SafetyEdge {
  userId: string;
  targetId: string;
  createdAt: Timestamp | null;
}

export interface Report {
  id: string;
  reporterId: string;
  targetType: 'post' | 'user' | 'community' | 'message';
  targetId: string;
  reason: string;
  details: string;
  status: 'open';
  createdAt: Timestamp | null;
}

export type ReferralRewardKey =
  | 'starter_badge'
  | 'exclusive_frame'
  | 'exclusive_theme'
  | 'golden_creator'
  | 'vip_decoration'
  | 'legendary_ambassador';

export type ReferralRewardType = 'badge' | 'frame' | 'theme' | 'decoration';

export type ReferralChannel =
  | 'whatsapp'
  | 'instagram'
  | 'telegram'
  | 'facebook'
  | 'copy_link'
  | 'native_share'
  | 'direct_invite';

export interface ReferralCodeDoc {
  code: string;
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  visitsCount: number;
  invitesSentCount: number;
  totalReferrals: number;
  verifiedReferrals: number;
  monthKey: string;
  monthlyVerifiedReferrals: number;
  unlockedRewards: ReferralRewardKey[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ReferralRecord {
  refereeUid: string;
  refereeUsername: string;
  refereeDisplayName: string;
  refereeAvatar: string;
  referrerUid: string;
  code: string;
  monthKey: string;
  status: 'pending' | 'verified';
  createdAt: Timestamp | null;
  verifiedAt: Timestamp | null;
}

export interface ReferralInviteRecord {
  id: string;
  referrerUid: string;
  code: string;
  channel: ReferralChannel;
  targetHint: string;
  status: 'pending' | 'accepted';
  createdAt: Timestamp | null;
}

export interface ReferralRewardRecord {
  id: string;
  uid: string;
  code: string;
  rewardKey: ReferralRewardKey;
  milestone: number;
  title: string;
  rewardType: ReferralRewardType;
  unlockedAt: Timestamp | null;
}
