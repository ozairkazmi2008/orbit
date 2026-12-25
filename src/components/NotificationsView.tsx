import React from 'react';
import {
  AtSign,
  Camera,
  CheckCheck,
  Gift,
  Heart,
  Mail,
  MessageCircle,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import { markAllNotificationsRead, markNotificationRead } from '../lib/orbitApi';
import { formatRelativeTime } from '../lib/validation';
import type { NotificationItem } from '../types/orbit';
import { EmptyState, OrbitAvatar } from './OrbitBrand';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  isGuest?: boolean;
  onRequireAuth?: (action: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenCommunity: (communityId: string) => void;
  onOpenConversation: (conversationId: string) => void;
  onOpenInvite?: () => void;
}

export function NotificationsView({
  notifications,
  isGuest = false,
  onRequireAuth,
  onOpenProfile,
  onOpenCommunity,
  onOpenConversation,
  onOpenInvite,
}: NotificationsViewProps) {
  if (isGuest) {
    return (
      <div className="space-y-4">
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5">
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">Notifications</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Real-time updates from your Orbit and Communities.
          </p>
        </div>
        <EmptyState
          title="Sign in to see your notifications"
          description="Followers, likes, replies, and private message alerts are available when you sign in to an ORBIT account."
          action={
            <button
              type="button"
              onClick={() => onRequireAuth?.('view your notifications')}
              className="px-4 py-2.5 rounded-xl orbit-gradient-btn text-white text-sm font-medium transition-colors"
            >
              Sign in / Create Account
            </button>
          }
        />
      </div>
    );
  }

  const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);

  const getLabelAndIcon = (item: NotificationItem) => {
    switch (item.type) {
      case 'follow':
        return { text: 'started following you', icon: <UserPlus className="w-3.5 h-3.5 text-[var(--accent-soft)]" /> };
      case 'like':
        return { text: 'liked your post', icon: <Heart className="w-3.5 h-3.5 text-[var(--accent-soft)]" /> };
      case 'comment':
        return { text: 'commented on your post', icon: <MessageCircle className="w-3.5 h-3.5 text-[var(--accent-soft)]" /> };
      case 'reply':
        return { text: 'replied to your comment', icon: <MessageCircle className="w-3.5 h-3.5 text-[var(--accent-soft)]" /> };
      case 'mention':
        return { text: 'mentioned you', icon: <AtSign className="w-3.5 h-3.5 text-[var(--accent-soft)]" /> };
      case 'community_request':
        return { text: 'requested to join your community', icon: <Users className="w-3.5 h-3.5 text-[var(--accent-soft)]" /> };
      case 'community_invite':
        return { text: 'approved your community request', icon: <Users className="w-3.5 h-3.5 text-[var(--accent-soft)]" /> };
      case 'message':
        return { text: 'sent you a private message', icon: <Mail className="w-3.5 h-3.5 text-[var(--accent-soft)]" /> };
      case 'snap':
        return { text: 'sent you an ORBIT IT Snap', icon: <Camera className="w-3.5 h-3.5 text-[var(--accent-soft)]" /> };
      case 'snap_screenshot':
        return { text: 'took a screenshot of your Snap', icon: <ShieldAlert className="w-3.5 h-3.5 text-amber-400" /> };
      case 'referral':
        return { text: 'joined ORBIT using your invite link!', icon: <Gift className="w-3.5 h-3.5 text-emerald-400" /> };
    }
  };

  const handleOpenTarget = (item: NotificationItem) => {
    if (!item.read) {
      void markNotificationRead(item.id, true);
    }
    if (item.type === 'community_request' || item.type === 'community_invite') {
      onOpenCommunity(item.targetId);
    } else if (item.type === 'message' || item.type === 'snap' || item.type === 'snap_screenshot') {
      onOpenConversation(item.targetId);
    } else if (item.type === 'referral' && onOpenInvite) {
      onOpenInvite();
    } else {
      onOpenProfile(item.actorId);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">Notifications</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Real-time updates from your Orbit and Communities.
          </p>
        </div>
        {unreadIds.length > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead(unreadIds)}
            className="px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)] hover:bg-[var(--hover-background)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
          >
            <CheckCheck className="w-3.5 h-3.5 text-[var(--accent-soft)]" />
            Mark all read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          title="You're all caught up."
          description="When someone follows you, reacts to your posts, or sends a message, you'll see it here."
        />
      ) : (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
          {notifications.map((item) => {
            const { text, icon } = getLabelAndIcon(item);
            return (
              <div
                key={item.id}
                className={`p-4 flex items-start justify-between gap-3 transition-colors ${
                  item.read ? 'bg-[var(--bg-card)]' : 'bg-[var(--accent-tint)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleOpenTarget(item)}
                  className="flex items-start gap-3 text-left min-w-0 flex-1"
                >
                  <OrbitAvatar src={item.actorAvatar} name={item.actorName} size="sm" orbitRing={false} />
                  <div className="min-w-0">
                    <p className="text-sm text-[var(--text-primary)] leading-snug">
                      <span className="font-semibold">{item.actorName}</span>{' '}
                      <span className="text-[var(--text-secondary)]">{text}</span>
                    </p>
                    {item.targetPreview && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-1">{item.targetPreview}</p>
                    )}
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                      {icon}
                      <span>{formatRelativeTime(item.createdAt ? item.createdAt.toDate() : null)}</span>
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void markNotificationRead(item.id, !item.read)}
                  className="text-[11px] font-medium text-[var(--accent-soft)] hover:underline shrink-0"
                >
                  {item.read ? 'Mark unread' : 'Mark read'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
