import React from 'react';
import {
  AtSign,
  Camera,
  CheckCheck,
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
  onOpenProfile: (uid: string) => void;
  onOpenCommunity: (communityId: string) => void;
  onOpenConversation: (conversationId: string) => void;
}

export function NotificationsView({
  notifications,
  onOpenProfile,
  onOpenCommunity,
  onOpenConversation,
}: NotificationsViewProps) {
  const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);

  const getLabelAndIcon = (item: NotificationItem) => {
    switch (item.type) {
      case 'follow':
        return { text: 'started following you', icon: <UserPlus className="w-3.5 h-3.5 text-[#D85465]" /> };
      case 'like':
        return { text: 'liked your post', icon: <Heart className="w-3.5 h-3.5 text-[#D85465]" /> };
      case 'comment':
        return { text: 'commented on your post', icon: <MessageCircle className="w-3.5 h-3.5 text-[#D85465]" /> };
      case 'reply':
        return { text: 'replied to your comment', icon: <MessageCircle className="w-3.5 h-3.5 text-[#D85465]" /> };
      case 'mention':
        return { text: 'mentioned you', icon: <AtSign className="w-3.5 h-3.5 text-[#D85465]" /> };
      case 'community_request':
        return { text: 'requested to join your Gravity Circle', icon: <Users className="w-3.5 h-3.5 text-[#D85465]" /> };
      case 'community_invite':
        return { text: 'approved your Gravity Circle request', icon: <Users className="w-3.5 h-3.5 text-[#D85465]" /> };
      case 'message':
        return { text: 'sent you a private message', icon: <Mail className="w-3.5 h-3.5 text-[#D85465]" /> };
      case 'snap':
        return { text: 'sent you an ORBIT IT Snap', icon: <Camera className="w-3.5 h-3.5 text-[#D85465]" /> };
      case 'snap_screenshot':
        return { text: 'took a screenshot of your Snap', icon: <ShieldAlert className="w-3.5 h-3.5 text-amber-600" /> };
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
    } else {
      onOpenProfile(item.actorId);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#EDE1E3] rounded-2xl p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)] flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#1B1718]">Notifications</h1>
          <p className="text-xs text-[#6E6265] mt-0.5">
            Real-time updates from your Orbit and Gravity Circles.
          </p>
        </div>
        {unreadIds.length > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead(unreadIds)}
            className="px-3 py-1.5 rounded-xl border border-[#EDE1E3] hover:bg-[#FDF5F6] text-xs font-medium text-[#1B1718] inline-flex items-center gap-1.5"
          >
            <CheckCheck className="w-3.5 h-3.5 text-[#D85465]" />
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
        <div className="bg-white border border-[#EDE1E3] rounded-2xl divide-y divide-[#EDE1E3] overflow-hidden shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
          {notifications.map((item) => {
            const { text, icon } = getLabelAndIcon(item);
            return (
              <div
                key={item.id}
                className={`p-4 flex items-start justify-between gap-3 transition-colors ${
                  item.read ? 'bg-white' : 'bg-[#FCEAEA]/45'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleOpenTarget(item)}
                  className="flex items-start gap-3 text-left min-w-0 flex-1"
                >
                  <OrbitAvatar src={item.actorAvatar} name={item.actorName} size="sm" orbitRing={false} />
                  <div className="min-w-0">
                    <p className="text-sm text-[#1B1718] leading-snug">
                      <span className="font-semibold">{item.actorName}</span>{' '}
                      <span className="text-[#6E6265]">{text}</span>
                    </p>
                    {item.targetPreview && (
                      <p className="mt-1 text-xs text-[#6E6265] line-clamp-1">{item.targetPreview}</p>
                    )}
                    <p className="mt-1 text-[11px] text-[#6E6265] inline-flex items-center gap-1.5">
                      {icon}
                      <span>{formatRelativeTime(item.createdAt ? item.createdAt.toDate() : null)}</span>
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void markNotificationRead(item.id, !item.read)}
                  className="text-[11px] font-medium text-[#C44556] hover:underline shrink-0"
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
