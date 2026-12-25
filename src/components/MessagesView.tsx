import React from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Copy,
  Eye,
  FileText,
  Flag,
  Flame,
  FolderOpen,
  Forward,
  Image as ImageIcon,
  Info,
  Loader2,
  MessageCircle,
  MessageSquarePlus,
  Mic,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldAlert,
  ShieldBan,
  Smile,
  SmilePlus,
  Square,
  Sticker,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  formatFileSize,
  uploadOrbitChatMedia,
  type ChatUploadCategory,
  type ChatUploadResult,
} from '../lib/media';
import {
  blockUser,
  deduplicateUsers,
  deleteMessage,
  editMessage,
  formatMessagePreview,
  getOrCreateConversation,
  getUserPublic,
  markConversationRead,
  markMessageRead,
  pinMessage,
  searchRegisteredUsers,
  sendMessage,
  setTypingStatus,
  toggleMessageReaction,
  unpinMessage,
} from '../lib/orbitApi';
import {
  EMOJI_CATEGORIES,
  GIF_CATEGORIES,
  ORBIT_GIFS,
  ORBIT_STICKERS,
  QUICK_REACTION_EMOJIS,
  STICKER_CATEGORIES,
  type GifCategory,
  type OrbitGifItem,
  type OrbitStickerItem,
  type StickerCategory,
} from '../lib/stickersAndGifs';
import { formatReadableError, formatRelativeTime, VALIDATION_LIMITS } from '../lib/validation';
import type {
  ChatMessageType,
  Conversation,
  Message,
  TypingStatus,
  UserPresence,
  UserPublic,
} from '../types/orbit';
import {
  AuthenticatedChatImage,
  AuthenticatedChatVideo,
  AuthenticatedDocumentCard,
  AuthenticatedVoicePlayer,
} from './AuthenticatedChatMedia';
import { ChatMediaDrawer } from './ChatMediaDrawer';
import {
  CreateGroupModal,
  ForwardMessageModal,
  GroupInfoModal,
  MediaLightboxModal,
} from './GroupChatModals';
import { EmptyState, OrbitAvatar, OrbitWordmark } from './OrbitBrand';
import { SnapViewerModal } from './SnapViewerModal';
import {
  OrbitGifCard,
  OrbitGifPickerTile,
  OrbitStickerBubble,
  OrbitStickerPreviewTile,
} from './StickerGifCatalog';

interface MessagesViewProps {
  currentUser: UserPublic;
  allUsers: UserPublic[];
  conversations: Conversation[];
  pendingConversation?: Conversation | null;
  conversationsLoading?: boolean;
  conversationsError?: string;
  selectedConversationId: string | null;
  onSelectConversation: (id: string | null) => void;
  onConversationOpened?: (conv: Conversation) => void;
  onRefreshConversations?: () => Promise<void>;
  followingIds?: Set<string>;
  blockedUserIds: Set<string>;
  onReportUser: (targetUid: string, label: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenExplore?: () => void;
  onOpenCommunities?: () => void;
  isGuest?: boolean;
  onRequireAuth?: (action: string) => void;
}

type InboxSection = 'messages' | 'requests';
type InboxFilter = 'all' | 'direct' | 'group';
type ComposerDrawer = 'none' | 'emoji' | 'sticker-gif' | 'attach';
type StickerGifTab = 'stickers' | 'gifs';

function formatMessageClock(date: Date | null): string {
  if (!date) return 'Sending...';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function isUserCurrentlyOnline(presence?: UserPresence): boolean {
  if (!presence || !presence.online) return false;
  if (!presence.lastSeenAt) return true;
  return Date.now() - presence.lastSeenAt.toMillis() < 180_000;
}

function formatPresenceLabel(presence?: UserPresence): string {
  if (!presence) return 'Offline';
  if (isUserCurrentlyOnline(presence)) return 'Online';
  if (!presence.lastSeenAt) return 'Offline';
  return `Last seen ${formatRelativeTime(presence.lastSeenAt.toDate())}`;
}

function formatDurationClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function MessagesView({
  currentUser,
  allUsers,
  conversations,
  pendingConversation = null,
  conversationsLoading = false,
  conversationsError = '',
  selectedConversationId,
  onSelectConversation,
  onConversationOpened,
  onRefreshConversations,
  followingIds = new Set<string>(),
  blockedUserIds,
  onReportUser,
  onOpenProfile,
  onOpenExplore,
  onOpenCommunities,
  isGuest = false,
  onRequireAuth,
}: MessagesViewProps) {
  const [convSearch, setConvSearch] = React.useState('');
  const [inboxSection, setInboxSection] = React.useState<InboxSection>('messages');
  const [inboxFilter, setInboxFilter] = React.useState<InboxFilter>('all');
  const [inlineRemoteUsers, setInlineRemoteUsers] = React.useState<UserPublic[] | null>(null);
  const [inlineSearchingUsers, setInlineSearchingUsers] = React.useState(false);
  const [acceptedRequestIds, setAcceptedRequestIds] = React.useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(`orbit_accepted_requests_${currentUser.uid}`);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
    } catch {
      return new Set();
    }
  });
  const [fetchedConv, setFetchedConv] = React.useState<Conversation | null>(null);
  const [convAccessError, setConvAccessError] = React.useState('');
  const [peerProfile, setPeerProfile] = React.useState<UserPublic | null>(null);

  const [messages, setMessages] = React.useState<Message[]>([]);
  const [messagesLoading, setMessagesLoading] = React.useState(false);
  const [messagesError, setMessagesError] = React.useState('');
  const [messagesRetryKey, setMessagesRetryKey] = React.useState(0);

  // Presence & Typing live maps
  const [presenceMap, setPresenceMap] = React.useState<Record<string, UserPresence>>({});
  const [typingUsers, setTypingUsers] = React.useState<TypingStatus[]>([]);

  // Composer & Message Actions state
  const [messageText, setMessageText] = React.useState('');
  const [replyingTo, setReplyingTo] = React.useState<{
    id: string;
    text: string;
    senderName: string;
  } | null>(null);
  const [editingMsg, setEditingMsg] = React.useState<Message | null>(null);
  const [sending, setSending] = React.useState(false);
  const [sendError, setSendError] = React.useState('');
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [reactionPickerMsgId, setReactionPickerMsgId] = React.useState<string | null>(null);

  // Multimedia & Upload state
  const [composerDrawer, setComposerDrawer] = React.useState<ComposerDrawer>('none');
  const [emojiCategory, setEmojiCategory] = React.useState(EMOJI_CATEGORIES[0].id);
  const [stickerGifTab, setStickerGifTab] = React.useState<StickerGifTab>('stickers');
  const [stickerCategory, setStickerCategory] = React.useState<StickerCategory>('Cosmic');
  const [gifCategory, setGifCategory] = React.useState<GifCategory>('Reactions');
  const [gifSearch, setGifSearch] = React.useState('');
  const [customMemeCaption, setCustomMemeCaption] = React.useState('');

  const [uploadProgress, setUploadProgress] = React.useState<number | null>(null);
  const [failedUpload, setFailedUpload] = React.useState<{
    file: Blob & { name?: string };
    category?: ChatUploadCategory;
    durationSec?: number;
    error: string;
  } | null>(null);
  const [pendingAttachment, setPendingAttachment] = React.useState<{
    upload: ChatUploadResult;
    messageType: ChatMessageType;
    durationSec?: number;
  } | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = React.useState(false);
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const audioChunksRef = React.useRef<BlobPart[]>([]);
  const recordTimerRef = React.useRef<number | null>(null);
  const recordSecondsRef = React.useRef(0);
  const cancelRecordingRef = React.useRef(false);

  // Search, Drawers & Modals
  const [showThreadSearch, setShowThreadSearch] = React.useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = React.useState('');
  const [activeMatchIdx, setActiveMatchIdx] = React.useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = React.useState<string | null>(null);
  const [showMediaDrawer, setShowMediaDrawer] = React.useState(false);
  const [showCreateGroupModal, setShowCreateGroupModal] = React.useState(false);
  const [showGroupInfoModal, setShowGroupInfoModal] = React.useState(false);
  const [forwardTargetMsg, setForwardTargetMsg] = React.useState<{
    message: Message;
    senderName: string;
  } | null>(null);
  const [lightboxPreview, setLightboxPreview] = React.useState<{
    resolvedUrl: string;
    mediaUrl: string;
    fileName: string;
  } | null>(null);
  const [activeSnapMsg, setActiveSnapMsg] = React.useState<Message | null>(null);

  // New Direct Chat picker state
  const [showNewPicker, setShowNewPicker] = React.useState(false);
  const [userSearch, setUserSearch] = React.useState('');
  const [searchingUsers, setSearchingUsers] = React.useState(false);
  const [remoteUsers, setRemoteUsers] = React.useState<UserPublic[] | null>(null);
  const [pickerError, setPickerError] = React.useState('');
  const [startingChatUid, setStartingChatUid] = React.useState<string | null>(null);
  const [refreshingInbox, setRefreshingInbox] = React.useState(false);

  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);
  const msgRefs = React.useRef<Record<string, HTMLDivElement | null>>({});
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);
  const photoVideoInputRef = React.useRef<HTMLInputElement | null>(null);
  const docInputRef = React.useRef<HTMLInputElement | null>(null);
  const gifUploadInputRef = React.useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = React.useRef<number | null>(null);
  const isTypingActiveRef = React.useRef(false);

  // Merge live conversations list with pendingConversation so freshly opened chats appear immediately
  const inboxConversations = React.useMemo(() => {
    const map = new Map<string, Conversation>();
    for (const c of conversations) map.set(c.id, c);
    if (pendingConversation && !map.has(pendingConversation.id)) {
      map.set(pendingConversation.id, pendingConversation);
    }
    return Array.from(map.values()).sort((a, b) => {
      const ta = a.lastMessageAt?.toMillis() ?? a.updatedAt?.toMillis() ?? Date.now();
      const tb = b.lastMessageAt?.toMillis() ?? b.updatedAt?.toMillis() ?? Date.now();
      return tb - ta;
    });
  }, [conversations, pendingConversation]);

  const activeConv =
    inboxConversations.find((c) => c.id === selectedConversationId) ||
    (fetchedConv && fetchedConv.id === selectedConversationId ? fetchedConv : null);

  const isGroupConv = activeConv?.type === 'group';
  const isGroupAdmin = Boolean(
    isGroupConv && activeConv?.adminIds?.includes(currentUser.uid)
  );
  const isMessagingRestrictedByAdmin = Boolean(
    isGroupConv && activeConv?.onlyAdminsCanMessage && !isGroupAdmin
  );
  const canManagePins = Boolean(
    activeConv && (!isGroupConv || isGroupAdmin || !activeConv.onlyAdminsCanEditInfo)
  );

  const otherId = !isGroupConv
    ? activeConv?.participantIds.find((id) => id !== currentUser.uid) || ''
    : '';
  const otherMeta = otherId ? activeConv?.participantMeta?.[otherId] : undefined;
  const cachedOtherUser = otherId ? allUsers.find((u) => u.uid === otherId) || null : null;
  const otherUser = cachedOtherUser || (peerProfile && peerProfile.uid === otherId ? peerProfile : null);
  const otherDisplayName = otherUser?.displayName || otherMeta?.displayName || 'ORBIT Member';
  const otherUsername = otherUser?.username || otherMeta?.username || '';
  const otherAvatar = otherUser?.avatarUrl || otherMeta?.avatarUrl || '';
  const isOtherBlocked = Boolean(!isGroupConv && otherId && blockedUserIds.has(otherId));
  const composerDisabled = isOtherBlocked || isMessagingRestrictedByAdmin;

  const getSenderMeta = React.useCallback(
    (senderUid: string) => {
      if (senderUid === currentUser.uid) {
        return {
          displayName: currentUser.displayName,
          username: currentUser.username,
          avatarUrl: currentUser.avatarUrl,
        };
      }
      const fromUsers = allUsers.find((u) => u.uid === senderUid);
      if (fromUsers) {
        return {
          displayName: fromUsers.displayName,
          username: fromUsers.username,
          avatarUrl: fromUsers.avatarUrl,
        };
      }
      const fromConv = activeConv?.participantMeta?.[senderUid];
      if (fromConv) {
        return {
          displayName: fromConv.displayName,
          username: fromConv.username,
          avatarUrl: fromConv.avatarUrl,
        };
      }
      return { displayName: 'ORBIT Member', username: '', avatarUrl: '' };
    },
    [currentUser, allUsers, activeConv]
  );

  // Resolve selected conversation directly from Firestore if not yet in inbox list
  React.useEffect(() => {
    setConvAccessError('');
    if (isGuest || !selectedConversationId) {
      setFetchedConv(null);
      return;
    }
    if (inboxConversations.some((c) => c.id === selectedConversationId)) {
      setFetchedConv(null);
      return;
    }
    let active = true;
    void getDoc(doc(db, 'conversations', selectedConversationId))
      .then((snap) => {
        if (!active) return;
        if (!snap.exists()) {
          setFetchedConv(null);
          setConvAccessError('This conversation could not be found.');
          return;
        }
        const data = snap.data() as Conversation;
        if (!data.participantIds?.includes(currentUser.uid)) {
          setFetchedConv(null);
          setConvAccessError('You do not have access to this private conversation.');
          return;
        }
        setFetchedConv(data);
      })
      .catch((err) => {
        if (!active) return;
        setFetchedConv(null);
        setConvAccessError(
          formatReadableError(err, 'You do not have permission to view this conversation.')
        );
      });
    return () => {
      active = false;
    };
  }, [isGuest, selectedConversationId, inboxConversations, currentUser.uid]);

  // Fetch peer user profile for DM if not in cached allUsers
  React.useEffect(() => {
    if (isGuest || !otherId || cachedOtherUser) {
      setPeerProfile(null);
      return;
    }
    let active = true;
    void getUserPublic(otherId)
      .then((u) => {
        if (active) setPeerProfile(u);
      })
      .catch(() => {
        if (active) setPeerProfile(null);
      });
    return () => {
      active = false;
    };
  }, [isGuest, otherId, cachedOtherUser]);

  // Subscribe to presence for visible DM peers and active conversation participants
  const trackedPresenceUids = React.useMemo(() => {
    if (isGuest) return [];
    const ids = new Set<string>();
    if (activeConv) {
      for (const pid of activeConv.participantIds) {
        if (pid !== currentUser.uid) ids.add(pid);
      }
    }
    for (const conv of inboxConversations.slice(0, 20)) {
      if (conv.type !== 'group') {
        const peer = conv.participantIds.find((id) => id !== currentUser.uid);
        if (peer) ids.add(peer);
      }
    }
    return Array.from(ids).slice(0, 25);
  }, [isGuest, activeConv, inboxConversations, currentUser.uid]);

  const trackedPresenceKey = trackedPresenceUids.join(',');
  React.useEffect(() => {
    if (isGuest || !trackedPresenceKey) return;
    const uids = trackedPresenceKey.split(',').filter(Boolean);
    const unsubs = uids.map((targetUid) =>
      onSnapshot(
        doc(db, 'presence', targetUid),
        (snap) => {
          if (snap.exists()) {
            const p = snap.data() as UserPresence;
            setPresenceMap((prev) => ({ ...prev, [targetUid]: p }));
          }
        },
        () => {}
      )
    );
    return () => {
      for (const u of unsubs) u();
    };
  }, [trackedPresenceKey]);

  // Clear unread count whenever active conversation has unread messages for currentUser
  const currentUnreadForActive = activeConv?.unreadCounts?.[currentUser.uid] || 0;
  React.useEffect(() => {
    if (isGuest || !activeConv || currentUnreadForActive <= 0) return;
    void markConversationRead(activeConv, currentUser.uid);
  }, [isGuest, activeConv, currentUnreadForActive, currentUser.uid]);

  // Real-time messages & typing listener for active conversation
  React.useEffect(() => {
    setSendError('');
    setReplyingTo(null);
    setEditingMsg(null);
    setPendingAttachment(null);
    setFailedUpload(null);
    setUploadProgress(null);
    setComposerDrawer('none');
    setShowThreadSearch(false);
    setThreadSearchQuery('');
    setReactionPickerMsgId(null);

    if (isGuest || !activeConv) {
      setMessages([]);
      setTypingUsers([]);
      setMessagesError('');
      setMessagesLoading(false);
      return;
    }

    setMessagesLoading(true);
    setMessagesError('');

    const q = query(
      collection(db, 'conversations', activeConv.id, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );

    const unsubMessages = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Message);
        list.sort((a, b) => {
          const ta = a.createdAt ? a.createdAt.toMillis() : Date.now() + 1000;
          const tb = b.createdAt ? b.createdAt.toMillis() : Date.now() + 1000;
          return ta - tb;
        });

        setMessages(list);
        setMessagesError('');
        setMessagesLoading(false);

        for (const m of list) {
          if (m.senderId !== currentUser.uid && !m.readBy.includes(currentUser.uid)) {
            void markMessageRead(activeConv.id, m.id, m.readBy, currentUser.uid);
          }
        }
      },
      (err) => {
        setMessagesError(formatReadableError(err, 'Unable to load messages for this conversation.'));
        setMessagesLoading(false);
      }
    );

    const unsubTyping = onSnapshot(
      collection(db, 'conversations', activeConv.id, 'typing'),
      (snap) => {
        const now = Date.now();
        const activeTypers = snap.docs
          .map((d) => d.data() as TypingStatus)
          .filter(
            (t) =>
              t.userId !== currentUser.uid &&
              t.isTyping &&
              (!t.updatedAt || now - t.updatedAt.toMillis() < 10_000)
          );
        setTypingUsers(activeTypers);
      },
      () => {}
    );

    const activeId = activeConv.id;
    return () => {
      unsubMessages();
      unsubTyping();
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      if (isTypingActiveRef.current) {
        isTypingActiveRef.current = false;
        void setTypingStatus(activeId, currentUser, false);
      }
    };
  }, [isGuest, activeConv?.id, currentUser.uid, messagesRetryKey]);

  React.useEffect(() => {
    if (!showThreadSearch) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeConv?.id, showThreadSearch]);

  // Clean up MediaRecorder on unmount
  React.useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        for (const track of mediaStreamRef.current.getTracks()) track.stop();
      }
    };
  }, []);

  // Debounced real backend user search inside the "New" conversation picker
  React.useEffect(() => {
    if (isGuest || !showNewPicker) return;
    const trimmed = userSearch.trim();
    if (!trimmed) {
      setRemoteUsers(null);
      setSearchingUsers(false);
      return;
    }
    let active = true;
    setSearchingUsers(true);
    setPickerError('');
    const timer = window.setTimeout(() => {
      void searchRegisteredUsers(trimmed)
        .then((res) => {
          if (!active) return;
          setRemoteUsers(res);
          setSearchingUsers(false);
        })
        .catch((err) => {
          if (!active) return;
          setPickerError(formatReadableError(err, 'Could not search users.'));
          setSearchingUsers(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isGuest, showNewPicker, userSearch]);

  // Inline people search from the main inbox search bar
  React.useEffect(() => {
    if (isGuest) return;
    const trimmed = convSearch.trim();
    if (!trimmed) {
      setInlineRemoteUsers(null);
      setInlineSearchingUsers(false);
      return;
    }
    let active = true;
    setInlineSearchingUsers(true);
    const timer = window.setTimeout(() => {
      void searchRegisteredUsers(trimmed)
        .then((res) => {
          if (!active) return;
          setInlineRemoteUsers(res);
          setInlineSearchingUsers(false);
        })
        .catch(() => {
          if (!active) return;
          setInlineSearchingUsers(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isGuest, convSearch]);

  const acceptMessageRequest = React.useCallback(
    (convId: string) => {
      setAcceptedRequestIds((prev) => {
        if (prev.has(convId)) return prev;
        const next = new Set(prev);
        next.add(convId);
        try {
          localStorage.setItem(
            `orbit_accepted_requests_${currentUser.uid}`,
            JSON.stringify(Array.from(next))
          );
        } catch {
          // Ignore storage quota issues
        }
        return next;
      });
    },
    [currentUser.uid]
  );

  // Also reload accepted requests when user changes
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(`orbit_accepted_requests_${currentUser.uid}`);
      if (!raw) {
        setAcceptedRequestIds(new Set());
        return;
      }
      const parsed = JSON.parse(raw);
      setAcceptedRequestIds(
        Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set()
      );
    } catch {
      setAcceptedRequestIds(new Set());
    }
  }, [currentUser.uid]);

  // In-conversation search matches
  const searchMatches = React.useMemo(() => {
    const q = threadSearchQuery.trim().toLowerCase();
    if (!showThreadSearch || !q) return [];
    return messages.filter(
      (m) =>
        (m.text && m.text.toLowerCase().includes(q)) ||
        (m.mediaName && m.mediaName.toLowerCase().includes(q))
    );
  }, [messages, showThreadSearch, threadSearchQuery]);

  React.useEffect(() => {
    setActiveMatchIdx(searchMatches.length > 0 ? searchMatches.length - 1 : 0);
  }, [threadSearchQuery, searchMatches.length]);

  const jumpToMessage = (messageId: string) => {
    const el = msgRefs.current[messageId];
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    window.setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
    }, 1800);
  };

  const triggerTypingUpdate = (val: string) => {
    if (!activeConv || composerDisabled) return;
    const hasText = val.trim().length > 0;
    if (hasText && !isTypingActiveRef.current) {
      isTypingActiveRef.current = true;
      void setTypingStatus(activeConv.id, currentUser, true);
    }
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    if (!hasText) {
      if (isTypingActiveRef.current) {
        isTypingActiveRef.current = false;
        void setTypingStatus(activeConv.id, currentUser, false);
      }
      return;
    }
    const convId = activeConv.id;
    typingTimeoutRef.current = window.setTimeout(() => {
      isTypingActiveRef.current = false;
      void setTypingStatus(convId, currentUser, false);
    }, 3500);
  };

  const clearTypingNow = () => {
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (activeConv && isTypingActiveRef.current) {
      isTypingActiveRef.current = false;
      void setTypingStatus(activeConv.id, currentUser, false);
    }
  };

  const runChatFileUpload = async (
    file: Blob & { name?: string },
    explicitCategory?: ChatUploadCategory,
    durationSec?: number
  ) => {
    if (!activeConv || composerDisabled) return;
    setFailedUpload(null);
    setSendError('');
    setComposerDrawer('none');
    setUploadProgress(5);
    try {
      const result = await uploadOrbitChatMedia({
        file,
        conversationId: activeConv.id,
        explicitCategory,
        onProgress: (pct) => setUploadProgress(pct),
      });
      setUploadProgress(null);

      let msgType: ChatMessageType = 'document';
      if (result.category === 'image') {
        msgType = result.mimeType === 'image/gif' ? 'gif' : 'image';
      } else if (result.category === 'video') {
        msgType = 'video';
      } else if (result.category === 'voice') {
        msgType = 'voice';
      }

      if (msgType === 'voice') {
        setSending(true);
        try {
          await sendMessage({
            conversation: activeConv,
            sender: currentUser,
            text: '',
            messageType: 'voice',
            mediaUrl: result.url,
            mediaName: result.fileName,
            mediaMimeType: result.mimeType,
            mediaSize: result.size,
            mediaDurationSec: durationSec || 1,
            replyTo: replyingTo,
          });
          setReplyingTo(null);
        } finally {
          setSending(false);
        }
      } else {
        setPendingAttachment({
          upload: result,
          messageType: msgType,
          durationSec,
        });
        inputRef.current?.focus();
      }
    } catch (err) {
      setUploadProgress(null);
      setFailedUpload({
        file,
        category: explicitCategory,
        durationSec,
        error: formatReadableError(err, 'File upload failed.'),
      });
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || sending || composerDisabled) return;

    // Handle Edit Mode
    if (editingMsg) {
      const clean = messageText.trim();
      if (!clean) return;
      setSending(true);
      setSendError('');
      try {
        const isLast = messages.length > 0 && messages[messages.length - 1].id === editingMsg.id;
        await editMessage(activeConv.id, editingMsg.id, clean, isLast);
        setEditingMsg(null);
        setMessageText('');
        clearTypingNow();
      } catch (err) {
        setSendError(formatReadableError(err, 'Could not save message edit.'));
      } finally {
        setSending(false);
      }
      return;
    }

    if (!messageText.trim() && !pendingAttachment) return;

    setSending(true);
    setSendError('');
    const textToSend = messageText;
    const replyPayload = replyingTo;
    const attachmentToSend = pendingAttachment;

    try {
      await sendMessage({
        conversation: activeConv,
        sender: currentUser,
        text: textToSend,
        messageType: attachmentToSend ? attachmentToSend.messageType : 'text',
        mediaUrl: attachmentToSend?.upload.url,
        mediaName: attachmentToSend?.upload.fileName,
        mediaMimeType: attachmentToSend?.upload.mimeType,
        mediaSize: attachmentToSend?.upload.size,
        mediaDurationSec: attachmentToSend?.durationSec,
        replyTo: replyPayload,
      });
      acceptMessageRequest(activeConv.id);
      setMessageText('');
      setReplyingTo(null);
      setPendingAttachment(null);
      setComposerDrawer('none');
      clearTypingNow();
      inputRef.current?.focus();
    } catch (err) {
      setSendError(formatReadableError(err, 'Failed to send message. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const handleSendSticker = async (sticker: OrbitStickerItem) => {
    if (!activeConv || sending || composerDisabled) return;
    setSending(true);
    setSendError('');
    setComposerDrawer('none');
    try {
      await sendMessage({
        conversation: activeConv,
        sender: currentUser,
        text: sticker.label,
        messageType: 'sticker',
        stickerId: sticker.id,
        replyTo: replyingTo,
      });
      setReplyingTo(null);
    } catch (err) {
      setSendError(formatReadableError(err, 'Could not send sticker.'));
    } finally {
      setSending(false);
    }
  };

  const handleSendGif = async (gif: OrbitGifItem) => {
    if (!activeConv || sending || composerDisabled) return;
    setSending(true);
    setSendError('');
    setComposerDrawer('none');
    const caption = customMemeCaption.trim();
    try {
      await sendMessage({
        conversation: activeConv,
        sender: currentUser,
        text: caption || gif.title,
        messageType: 'gif',
        gifId: gif.id,
        replyTo: replyingTo,
      });
      setCustomMemeCaption('');
      setReplyingTo(null);
    } catch (err) {
      setSendError(formatReadableError(err, 'Could not send GIF.'));
    } finally {
      setSending(false);
    }
  };

  const startVoiceRecording = async () => {
    if (!activeConv || composerDisabled || isRecording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setSendError('Voice recording is not supported in this browser. You can attach an audio file instead.');
      return;
    }
    setSendError('');
    setComposerDrawer('none');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      cancelRecordingRef.current = false;
      recordSecondsRef.current = 0;
      setRecordingSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        for (const t of stream.getTracks()) t.stop();
        mediaStreamRef.current = null;
        setIsRecording(false);

        if (cancelRecordingRef.current) return;
        const finalType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: finalType });
        const ext = finalType.includes('mp4') ? 'm4a' : finalType.includes('ogg') ? 'ogg' : 'webm';
        const namedBlob = Object.assign(blob, { name: `voice-note.${ext}` });
        if (namedBlob.size > 0) {
          void runChatFileUpload(namedBlob, 'voice', Math.max(1, recordSecondsRef.current));
        }
      };

      recorder.start();
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordingSeconds(recordSecondsRef.current);
        if (recordSecondsRef.current >= 300) {
          recorder.stop();
        }
      }, 1000);
    } catch {
      setSendError('Microphone permission denied. Please allow microphone access to record voice messages.');
    }
  };

  const stopVoiceRecording = (cancel: boolean) => {
    cancelRecordingRef.current = cancel;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      setIsRecording(false);
    }
  };

  const handleDeleteMessage = async (msg: Message) => {
    if (!activeConv || msg.senderId !== currentUser.uid || deletingId) return;
    setDeletingId(msg.id);
    setSendError('');
    try {
      const isLastMsg = messages.length > 0 && messages[messages.length - 1].id === msg.id;
      let replacement:
        | {
            text: string;
            senderId: string;
            createdAt: Message['createdAt'];
            messageType?: ChatMessageType;
            mediaName?: string;
          }
        | null
        | undefined = undefined;
      if (isLastMsg) {
        const prevMsg = messages.length >= 2 ? messages[messages.length - 2] : null;
        replacement = prevMsg
          ? {
              text: prevMsg.text,
              senderId: prevMsg.senderId,
              createdAt: prevMsg.createdAt,
              messageType: prevMsg.messageType,
              mediaName: prevMsg.mediaName,
            }
          : null;
      }
      await deleteMessage(activeConv.id, msg.id, replacement);
    } catch (err) {
      setSendError(formatReadableError(err, 'Could not delete message.'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyText = async (msg: Message) => {
    const text = msg.text || msg.mediaName || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1500);
    } catch {
      setSendError('Could not copy to clipboard.');
    }
  };

  const handleStartConversation = async (target: UserPublic) => {
    setPickerError('');
    setStartingChatUid(target.uid);
    try {
      const conv = await getOrCreateConversation(currentUser, target);
      acceptMessageRequest(conv.id);
      setShowNewPicker(false);
      setUserSearch('');
      setConvSearch('');
      setInboxSection('messages');
      onConversationOpened?.(conv);
      onSelectConversation(conv.id);
    } catch (err) {
      setPickerError(formatReadableError(err, 'Could not start conversation.'));
    } finally {
      setStartingChatUid(null);
    }
  };

  const handleManualInboxRefresh = async () => {
    if (!onRefreshConversations || refreshingInbox) return;
    setRefreshingInbox(true);
    try {
      await onRefreshConversations();
    } finally {
      setRefreshingInbox(false);
    }
  };

  const isConversationRequest = React.useCallback(
    (conv: Conversation) => {
      if (conv.type === 'group') return false;
      const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
      if (!peerId || followingIds.has(peerId) || acceptedRequestIds.has(conv.id)) return false;
      if (conv.createdBy === currentUser.uid) return false;
      if (conv.lastSenderId && conv.lastSenderId !== currentUser.uid) {
        return true;
      }
      return false;
    },
    [currentUser.uid, followingIds, acceptedRequestIds]
  );

  const primaryConversations = React.useMemo(
    () =>
      inboxConversations.filter((conv) => {
        if (conv.type !== 'group') {
          const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
          if (blockedUserIds.has(peerId)) return false;
        }
        return !isConversationRequest(conv);
      }),
    [inboxConversations, currentUser.uid, blockedUserIds, isConversationRequest]
  );

  const requestConversations = React.useMemo(
    () =>
      inboxConversations.filter((conv) => {
        if (conv.type === 'group') return false;
        const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
        if (blockedUserIds.has(peerId)) return false;
        return isConversationRequest(conv);
      }),
    [inboxConversations, currentUser.uid, blockedUserIds, isConversationRequest]
  );

  const visibleConversations = React.useMemo(() => {
    const baseList =
      inboxSection === 'requests' ? requestConversations : primaryConversations;
    return baseList.filter((conv) => {
      const isGroup = conv.type === 'group';
      if (inboxSection === 'messages') {
        if (inboxFilter === 'direct' && isGroup) return false;
        if (inboxFilter === 'group' && !isGroup) return false;
      }

      const term = convSearch.trim().toLowerCase().replace(/^@/, '');
      if (isGroup) {
        if (!term) return true;
        return (
          (conv.groupName || '').toLowerCase().includes(term) ||
          conv.lastMessageText.toLowerCase().includes(term)
        );
      }

      const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
      const peer = allUsers.find((u) => u.uid === peerId);
      const meta = conv.participantMeta?.[peerId];
      const displayName = peer?.displayName || meta?.displayName || '';
      const username = peer?.username || meta?.username || '';
      if (!term) return true;
      return (
        displayName.toLowerCase().includes(term) ||
        username.toLowerCase().includes(term) ||
        conv.lastMessageText.toLowerCase().includes(term)
      );
    });
  }, [
    inboxSection,
    requestConversations,
    primaryConversations,
    inboxFilter,
    convSearch,
    currentUser.uid,
    allUsers,
  ]);

  const inlineMatchingPeople = React.useMemo(() => {
    const term = convSearch.trim().toLowerCase().replace(/^@/, '');
    if (!term) return [];
    const combined =
      inlineRemoteUsers !== null
        ? deduplicateUsers([...inlineRemoteUsers, ...allUsers])
        : deduplicateUsers(allUsers);
    return combined
      .filter(
        (u) =>
          u.uid !== currentUser.uid &&
          !blockedUserIds.has(u.uid) &&
          (u.displayName.toLowerCase().includes(term) || u.username.toLowerCase().includes(term))
      )
      .slice(0, 6);
  }, [convSearch, inlineRemoteUsers, allUsers, currentUser.uid, blockedUserIds]);

  const pickerSourceUsers = React.useMemo(() => {
    const combined =
      userSearch.trim() && remoteUsers !== null
        ? deduplicateUsers([...remoteUsers, ...allUsers])
        : deduplicateUsers(allUsers);
    return combined.filter((u) => {
      if (u.uid === currentUser.uid || blockedUserIds.has(u.uid)) return false;
      const term = userSearch.trim().toLowerCase().replace(/^@/, '');
      if (!term) return true;
      return (
        u.displayName.toLowerCase().includes(term) ||
        u.username.toLowerCase().includes(term)
      );
    });
  }, [allUsers, remoteUsers, userSearch, currentUser.uid, blockedUserIds]);

  const filteredGifs = React.useMemo(() => {
    const q = gifSearch.trim().toLowerCase();
    return ORBIT_GIFS.filter((g) => {
      if (q) {
        return (
          g.title.toLowerCase().includes(q) ||
          g.topText.toLowerCase().includes(q) ||
          g.bottomText.toLowerCase().includes(q) ||
          g.keywords.some((k) => k.includes(q))
        );
      }
      return g.category === gifCategory;
    });
  }, [gifSearch, gifCategory]);

  const activeEmojiList =
    EMOJI_CATEGORIES.find((c) => c.id === emojiCategory)?.emojis || EMOJI_CATEGORIES[0].emojis;

  const hasSelectedThread = Boolean(selectedConversationId);
  const peerPresence = otherId ? presenceMap[otherId] : undefined;
  const peerOnline = isUserCurrentlyOnline(peerPresence);
  const activeIsRequest = Boolean(activeConv && isConversationRequest(activeConv));
  const totalUnreadMessages = React.useMemo(
    () =>
      primaryConversations.reduce(
        (sum, c) => sum + (c.unreadCounts?.[currentUser.uid] || 0),
        0
      ),
    [primaryConversations, currentUser.uid]
  );

  const typingText = React.useMemo(() => {
    if (typingUsers.length === 0) return '';
    if (typingUsers.length === 1) return `${typingUsers[0].displayName} is typing...`;
    if (typingUsers.length === 2) {
      return `${typingUsers[0].displayName} and ${typingUsers[1].displayName} are typing...`;
    }
    return `${typingUsers[0].displayName} and ${typingUsers.length - 1} others are typing...`;
  }, [typingUsers]);

  if (isGuest) {
    return (
      <div className="orbit-fade-up max-w-3xl mx-auto space-y-5">
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-6 sm:p-10 shadow-[0_18px_45px_-18px_rgba(0,0,0,0.8)] text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--accent-tint)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-soft)]">
            <MessageCircle className="w-7 h-7" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] text-balance">
              Conversations start here
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Sign in or create an ORBIT account to send private messages, manage message requests, and chat with friends in real time.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {onRequireAuth && (
              <button
                type="button"
                onClick={() => onRequireAuth('send and receive private messages')}
                className="px-6 py-3 rounded-2xl orbit-gradient-btn text-white text-sm font-semibold transition-all active:scale-[0.98]"
              >
                Sign in / Create Account
              </button>
            )}
            {onOpenExplore && (
              <button
                type="button"
                onClick={onOpenExplore}
                className="px-5 py-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card-elevated)] hover:bg-[var(--active-surface)] text-sm font-medium text-[var(--text-primary)] inline-flex items-center gap-2 transition-colors"
              >
                <Compass className="w-4 h-4 text-[var(--accent-soft)]" />
                Explore Discover
              </button>
            )}
          </div>
        </div>

        {(onOpenCommunities || onOpenExplore) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {onOpenCommunities && (
              <button
                type="button"
                onClick={onOpenCommunities}
                className="p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[var(--accent-border)] text-left transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[var(--accent-tint)] text-[var(--accent-soft)] flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-soft)]">
                      Browse Communities
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Join public conversation circles across shared topics
                    </p>
                  </div>
                </div>
              </button>
            )}
            {onOpenExplore && (
              <button
                type="button"
                onClick={onOpenExplore}
                className="p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[var(--accent-border)] text-left transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[var(--accent-tint)] text-[var(--accent-soft)] flex items-center justify-center shrink-0">
                    <Compass className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-soft)]">
                      Discover People &amp; Topics
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Read public conversations and see trending discussions
                    </p>
                  </div>
                </div>
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="orbit-fade-up bg-[var(--bg-sidebar)] border border-[var(--border-color)] rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-8.25rem)] lg:h-[calc(100vh-3.75rem)] min-h-[540px] max-h-[880px] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]">
      {/* Left Conversation Inbox */}
      <div
        className={`md:col-span-5 lg:col-span-4 border-b md:border-b-0 md:border-r border-[var(--border-color)] flex-col min-h-0 bg-[var(--bg-sidebar)] ${
          hasSelectedThread ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Top Screen 1 Brand + Action Row */}
        <div className="px-4 sm:px-5 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
          <div className="pt-1">
            <OrbitWordmark size="md" showSwoosh />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onRefreshConversations && (
              <button
                type="button"
                aria-label="Refresh conversations"
                title="Refresh"
                disabled={refreshingInbox}
                onClick={() => void handleManualInboxRefresh()}
                className="w-9 h-9 rounded-full border border-[var(--border-color)] bg-[var(--input-background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-background)] disabled:opacity-50 inline-flex items-center justify-center transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${refreshingInbox ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              aria-label="Search conversations"
              title="Search"
              onClick={() => searchInputRef.current?.focus()}
              className="w-9 h-9 rounded-full border border-[var(--border-color)] bg-[var(--input-background)] text-[var(--text-primary)] hover:bg-[var(--hover-background)] inline-flex items-center justify-center transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowCreateGroupModal(true)}
              title="New Group Chat"
              aria-label="New Group Chat"
              className="w-9 h-9 rounded-full border border-[var(--border-color)] bg-[var(--input-background)] text-[var(--text-primary)] hover:border-[var(--accent-border)] hover:text-[var(--accent-soft)] inline-flex items-center justify-center transition-colors"
            >
              <Users className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="New Message"
              title="New Message"
              onClick={() => {
                setShowNewPicker((v) => !v);
                setPickerError('');
              }}
              className="w-9 h-9 rounded-full orbit-gradient-btn text-white inline-flex items-center justify-center transition-transform active:scale-95"
            >
              <Plus className="w-4.5 h-4.5" strokeWidth={2.5} />
            </button>
          </div>
        </div>

        {/* Messages Title + Requests Pill Row */}
        <div className="px-4 sm:px-5 pt-2 pb-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex items-center gap-2">
            <h1 className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
              {inboxSection === 'requests' ? 'Message Requests' : 'Messages'}
            </h1>
            {inboxSection === 'messages' && totalUnreadMessages > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--accent-tint-strong)] border border-[var(--accent-border)] text-[var(--accent-soft)] text-[11px] font-bold tabular-nums">
                {totalUnreadMessages}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              setInboxSection((prev) => (prev === 'requests' ? 'messages' : 'requests'))
            }
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all whitespace-nowrap ${
              inboxSection === 'requests'
                ? 'bg-[var(--accent-tint-strong)] border-[var(--accent-border)] text-[var(--accent-soft)]'
                : 'bg-[var(--input-background)] border-[var(--border-strong)] text-[#D8D6E2] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]'
            }`}
          >
            {inboxSection === 'requests'
              ? 'All Messages'
              : `Requests (${requestConversations.length})`}
          </button>
        </div>

        {/* Dark Search Bar + Subtle Filters */}
        <div className="px-4 sm:px-5 pb-3 border-b border-[var(--border-color)] space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
              placeholder="Search people or conversations..."
              className="w-full pl-10 pr-9 py-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--input-background)] text-sm text-white placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-card-elevated)] focus:border-[var(--accent-primary)] focus:outline-none transition-colors"
            />
            {convSearch && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setConvSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-background)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {inboxSection === 'messages' && (
            <div className="flex items-center gap-1.5">
              {([
                { id: 'all', label: 'All' },
                { id: 'direct', label: 'Direct' },
                { id: 'group', label: 'Groups' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInboxFilter(tab.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    inboxFilter === tab.id
                      ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)] border border-[var(--accent-border)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-elevated)] border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* New Message Quick Picker */}
        {showNewPicker && (
          <div className="p-3.5 border-b border-[var(--border-color)] bg-[var(--bg-card)] space-y-2.5 shrink-0 orbit-fade-up">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">New Message</span>
              <button
                type="button"
                onClick={() => setShowNewPicker(false)}
                className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-background)]"
                aria-label="Close new message picker"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="relative">
              <input
                type="text"
                autoFocus
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Type a name or @username..."
                className="w-full px-3.5 py-2 pr-8 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card-elevated)] text-xs text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              {searchingUsers && (
                <Loader2 className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
              )}
            </div>
            {pickerError && (
              <p className="text-[11px] text-rose-400 leading-snug">{pickerError}</p>
            )}
            <div className="max-h-48 overflow-y-auto space-y-1">
              {pickerSourceUsers.length === 0 ? (
                <p className="text-[11px] text-[var(--text-secondary)] py-3 text-center">
                  {searchingUsers ? 'Searching people...' : 'No matching people found.'}
                </p>
              ) : (
                pickerSourceUsers.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    disabled={startingChatUid === u.uid}
                    onClick={() => void handleStartConversation(u)}
                    className="w-full flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-[var(--hover-background)] text-left transition-colors disabled:opacity-60"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="sm" orbitRing={false} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{u.displayName}</p>
                        <p className="text-[11px] text-[var(--text-secondary)] truncate">@{u.username}</p>
                      </div>
                    </div>
                    {startingChatUid === u.uid ? (
                      <Loader2 className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-spin shrink-0" />
                    ) : (
                      <span className="text-[11px] font-semibold text-[var(--accent-soft)] shrink-0">Chat</span>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
          {conversationsError ? (
            <div className="p-4 m-3 rounded-2xl bg-rose-950/50 border border-rose-500/30 text-xs text-rose-200 space-y-2">
              <p>{conversationsError}</p>
              {onRefreshConversations && (
                <button
                  type="button"
                  onClick={() => void handleManualInboxRefresh()}
                  className="px-3 py-1.5 rounded-xl bg-[var(--bg-card-elevated)] border border-rose-500/30 text-rose-200 font-medium hover:bg-rose-950"
                >
                  Retry
                </button>
              )}
            </div>
          ) : conversationsLoading && visibleConversations.length === 0 && !convSearch.trim() ? (
            <div className="p-10 flex flex-col items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
              <Loader2 className="w-5 h-5 text-[var(--accent-primary)] animate-spin" />
              <span>Loading conversations...</span>
            </div>
          ) : visibleConversations.length === 0 && inlineMatchingPeople.length === 0 ? (
            <div className="p-8 text-center space-y-2.5">
              <div className="w-11 h-11 mx-auto rounded-2xl bg-[var(--accent-tint)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-soft)]">
                <MessageCircle className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {inboxSection === 'requests'
                  ? 'No message requests'
                  : convSearch.trim()
                    ? 'No matching conversations'
                    : 'Your inbox is quiet'}
              </p>
              <p className="text-xs text-[var(--text-secondary)] max-w-[230px] mx-auto leading-relaxed">
                {inboxSection === 'requests'
                  ? 'Messages from people you do not follow yet will appear neatly here.'
                  : convSearch.trim()
                    ? `No chats or people matched "${convSearch}".`
                    : 'Start a conversation using + or discover people in Discover.'}
              </p>
              {inboxSection === 'messages' && !convSearch.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setShowNewPicker(true);
                    setPickerError('');
                  }}
                  className="mt-1 px-4 py-2 rounded-full orbit-gradient-btn text-white text-xs font-semibold transition-transform active:scale-95"
                >
                  Start a conversation
                </button>
              )}
            </div>
          ) : (
            <>
              {visibleConversations.map((conv) => {
                const isGroup = conv.type === 'group';
                const peerId = !isGroup
                  ? conv.participantIds.find((id) => id !== currentUser.uid) || ''
                  : '';
                const peer = peerId ? allUsers.find((u) => u.uid === peerId) : undefined;
                const meta = peerId ? conv.participantMeta?.[peerId] : undefined;
                const title = isGroup
                  ? conv.groupName || 'Group Chat'
                  : peer?.displayName || meta?.displayName || 'ORBIT Member';
                const subtitle = isGroup
                  ? `${conv.participantIds.length} members`
                  : peer?.username || meta?.username
                    ? `@${peer?.username || meta?.username}`
                    : '';
                const avatar = isGroup
                  ? conv.groupAvatarUrl || ''
                  : peer?.avatarUrl || meta?.avatarUrl || '';
                const online = !isGroup && Boolean(peerId && isUserCurrentlyOnline(presenceMap[peerId]));
                const unread = conv.unreadCounts?.[currentUser.uid] || 0;
                const selected = conv.id === selectedConversationId;
                const sentByMe = Boolean(conv.lastSenderId && conv.lastSenderId === currentUser.uid);

                let senderPrefix = '';
                if (conv.lastMessageText && conv.lastSenderId) {
                  if (sentByMe) {
                    senderPrefix = 'You: ';
                  } else if (isGroup) {
                    const senderName =
                      allUsers.find((u) => u.uid === conv.lastSenderId)?.displayName ||
                      conv.participantMeta?.[conv.lastSenderId]?.displayName;
                    if (senderName) senderPrefix = `${senderName.split(' ')[0]}: `;
                  }
                }
                const lastPreview = conv.lastMessageText
                  ? `${senderPrefix}${conv.lastMessageText}`
                  : 'Say hello to start chatting';

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className={`w-full px-4 py-3.5 flex items-center gap-3.5 text-left transition-colors ${
                      selected
                        ? 'bg-[#1D1724] border-l-2 border-[var(--accent-primary)]'
                        : 'hover:bg-[var(--bg-sidebar)]'
                    }`}
                  >
                    <div className="relative shrink-0">
                      {isGroup && !avatar ? (
                        <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[var(--accent-tint-strong)] to-[#7C3AED]/30 border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-soft)]">
                          <Users className="w-5 h-5" />
                        </div>
                      ) : (
                        <OrbitAvatar src={avatar} name={title} size="md" orbitRing={false} />
                      )}
                      {online && (
                        <span
                          title="Online"
                          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#0D0D14]"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{title}</p>
                        <span className="text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                          {formatRelativeTime(conv.lastMessageAt ? conv.lastMessageAt.toDate() : null)}
                        </span>
                      </div>
                      {subtitle && (
                        <p className="text-[11px] text-[var(--text-muted)] truncate">{subtitle}</p>
                      )}
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p
                          className={`text-xs truncate ${
                            unread > 0 ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {lastPreview}
                        </p>
                        {unread > 0 ? (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full orbit-gradient-btn text-white text-[10px] font-bold tabular-nums inline-flex items-center justify-center shrink-0">
                            {unread}
                          </span>
                        ) : sentByMe ? (
                          <Check className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Inline People Search Results when searching from main search bar */}
              {convSearch.trim() && (inlineSearchingUsers || inlineMatchingPeople.length > 0) && (
                <div className="p-3.5 bg-[var(--bg-sidebar)] space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      People on ORBIT
                    </span>
                    {inlineSearchingUsers && (
                      <Loader2 className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-spin" />
                    )}
                  </div>
                  {inlineMatchingPeople.map((u) => (
                    <button
                      key={u.uid}
                      type="button"
                      disabled={startingChatUid === u.uid}
                      onClick={() => void handleStartConversation(u)}
                      className="w-full p-2.5 rounded-2xl bg-[var(--hover-background)] border border-[var(--border-color)] hover:border-[var(--accent-border)] flex items-center justify-between gap-2.5 text-left transition-colors disabled:opacity-60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="sm" orbitRing={false} />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {u.displayName}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">@{u.username}</p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-[var(--accent-tint-strong)] text-[var(--accent-soft)] text-[11px] font-semibold shrink-0">
                        {startingChatUid === u.uid ? 'Opening...' : 'Message'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Right Active Thread + Optional Media Drawer */}
      <div
        className={`relative md:col-span-7 lg:col-span-8 flex min-h-0 bg-[var(--bg-primary)] ${
          hasSelectedThread ? 'flex' : 'hidden md:flex'
        }`}
      >
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 bg-gradient-to-b from-[#0B0B10] to-[#110D16]">
              {convAccessError ? (
                <div className="max-w-sm w-full bg-[var(--bg-card)] border border-rose-500/30 rounded-2xl p-5 text-center space-y-3">
                  <AlertCircle className="w-6 h-6 text-rose-400 mx-auto" />
                  <p className="text-sm font-semibold text-white">Cannot open conversation</p>
                  <p className="text-xs text-[var(--text-secondary)]">{convAccessError}</p>
                  <button
                    type="button"
                    onClick={() => onSelectConversation(null)}
                    className="px-3.5 py-1.5 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-color)] text-xs font-medium text-[var(--text-primary)]"
                  >
                    Back to inbox
                  </button>
                </div>
              ) : (
                <div className="max-w-sm w-full text-center space-y-4">
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--accent-tint)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-soft)]">
                    <MessageCircle className="w-7 h-7" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                      Your ORBIT conversations
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      Select a chat from the left, or start a new conversation with anyone on ORBIT.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewPicker(true);
                        setPickerError('');
                      }}
                      className="px-4 py-2.5 rounded-xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-transform active:scale-95"
                    >
                      <MessageSquarePlus className="w-4 h-4" />
                      New Message
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCreateGroupModal(true)}
                      className="px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--input-background)] hover:bg-[var(--hover-background)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Users className="w-4 h-4 text-[var(--accent-soft)]" />
                      New Group
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-3.5 sm:px-5 py-3 bg-[var(--bg-card)] border-b border-[var(--border-color)] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    aria-label="Back to conversations"
                    onClick={() => onSelectConversation(null)}
                    className="md:hidden p-1.5 -ml-1 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-background)]"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  {isGroupConv ? (
                    <button
                      type="button"
                      onClick={() => setShowGroupInfoModal(true)}
                      className="flex items-center gap-3 text-left min-w-0"
                    >
                      {activeConv.groupAvatarUrl ? (
                        <OrbitAvatar
                          src={activeConv.groupAvatarUrl}
                          name={activeConv.groupName || 'Group'}
                          size="sm"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[var(--accent-tint-strong)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-soft)] shrink-0">
                          <Users className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate hover:text-[var(--accent-soft)]">
                          {activeConv.groupName || 'Group Chat'}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {typingText || `${activeConv.participantIds.length} members · Tap for info`}
                        </p>
                      </div>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => otherId && onOpenProfile(otherId)}
                      className="flex items-center gap-3 text-left min-w-0"
                    >
                      <div className="relative shrink-0">
                        <OrbitAvatar src={otherAvatar} name={otherDisplayName} size="sm" />
                        {peerOnline && (
                          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[var(--bg-card)]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate hover:text-[var(--accent-soft)]">
                          {otherDisplayName}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {typingText ? (
                            <span className="text-[var(--accent-soft)] font-medium">{typingText}</span>
                          ) : (
                            <>
                              {otherUsername ? `@${otherUsername} · ` : ''}
                              <span className={peerOnline ? 'text-emerald-400 font-medium' : ''}>
                                {formatPresenceLabel(peerPresence)}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Search in conversation"
                    aria-label="Search in conversation"
                    onClick={() => {
                      setShowThreadSearch((v) => !v);
                      setThreadSearchQuery('');
                    }}
                    className={`p-2 rounded-xl transition-colors ${
                      showThreadSearch
                        ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--subtle-overlay-strong)]'
                    }`}
                  >
                    <Search className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Shared media & files"
                    aria-label="Shared media and files"
                    onClick={() => setShowMediaDrawer((v) => !v)}
                    className={`p-2 rounded-xl transition-colors ${
                      showMediaDrawer
                        ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--subtle-overlay-strong)]'
                    }`}
                  >
                    <FolderOpen className="w-4 h-4" />
                  </button>
                  {isGroupConv ? (
                    <button
                      type="button"
                      title="Group info & members"
                      aria-label="Group info and members"
                      onClick={() => setShowGroupInfoModal(true)}
                      className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--accent-soft)] hover:bg-[var(--subtle-overlay-strong)] transition-colors"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        title="Report user"
                        onClick={() =>
                          otherId && onReportUser(otherId, `@${otherUsername || otherId}`)
                        }
                        className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--subtle-overlay-strong)] transition-colors"
                      >
                        <Flag className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title="Block user"
                        onClick={() => {
                          if (otherId) {
                            void blockUser(currentUser.uid, otherId);
                            onSelectConversation(null);
                          }
                        }}
                        className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      >
                        <ShieldBan className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* In-Conversation Search Bar */}
              {showThreadSearch && (
                <div className="px-4 py-2 bg-[var(--input-background)] border-b border-[var(--border-color)] flex items-center gap-2 shrink-0">
                  <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={threadSearchQuery}
                    onChange={(e) => setThreadSearchQuery(e.target.value)}
                    placeholder="Search messages or filenames..."
                    className="flex-1 bg-transparent text-xs text-white placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                  {threadSearchQuery.trim() && (
                    <span className="text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                      {searchMatches.length === 0
                        ? '0 matches'
                        : `${activeMatchIdx + 1} / ${searchMatches.length}`}
                    </span>
                  )}
                  {searchMatches.length > 0 && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        aria-label="Previous match"
                        onClick={() => {
                          const prev =
                            (activeMatchIdx - 1 + searchMatches.length) % searchMatches.length;
                          setActiveMatchIdx(prev);
                          jumpToMessage(searchMatches[prev].id);
                        }}
                        className="p-1 rounded hover:bg-[var(--hover-background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next match"
                        onClick={() => {
                          const next = (activeMatchIdx + 1) % searchMatches.length;
                          setActiveMatchIdx(next);
                          jumpToMessage(searchMatches[next].id);
                        }}
                        className="p-1 rounded hover:bg-[var(--hover-background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    aria-label="Close search"
                    onClick={() => {
                      setShowThreadSearch(false);
                      setThreadSearchQuery('');
                    }}
                    className="p-1 rounded hover:bg-[var(--hover-background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Pinned Message Banner */}
              {activeConv.pinnedMessageId && activeConv.pinnedMessagePreview && (
                <div className="px-4 py-2 bg-[var(--accent-tint)] border-b border-[var(--border-color)] flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => jumpToMessage(activeConv.pinnedMessageId!)}
                    className="flex items-center gap-2 min-w-0 text-left flex-1"
                  >
                    <Pin className="w-3.5 h-3.5 text-[var(--accent-soft)] shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-soft)] block">
                        Pinned Message
                      </span>
                      <p className="text-xs text-[var(--text-primary)] truncate">
                        {activeConv.pinnedMessagePreview}
                      </p>
                    </div>
                  </button>
                  {canManagePins && (
                    <button
                      type="button"
                      title="Unpin message"
                      aria-label="Unpin message"
                      onClick={() => void unpinMessage(activeConv.id)}
                      className="p-1 rounded text-[var(--accent-soft)] hover:bg-[var(--hover-background)] shrink-0"
                    >
                      <PinOff className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Message Request Banner */}
              {activeIsRequest && !isGroupConv && (
                <div className="px-4 py-2.5 bg-[var(--accent-tint)] border-b border-[var(--border-color)] flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <p className="text-xs text-[var(--text-primary)]">
                    <span className="font-semibold">Message request</span>{' '}
                    <span className="text-[var(--text-secondary)]">
                      · {otherUsername ? `@${otherUsername}` : otherDisplayName} is not in your following list.
                    </span>
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        acceptMessageRequest(activeConv.id);
                        setInboxSection('messages');
                      }}
                      className="px-3 py-1.5 rounded-xl orbit-gradient-btn text-white text-xs font-semibold transition-transform active:scale-95"
                    >
                      Accept
                    </button>
                    {otherId && (
                      <button
                        type="button"
                        onClick={() => {
                          void blockUser(currentUser.uid, otherId);
                          onSelectConversation(null);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-rose-500/35 bg-rose-950/40 hover:bg-rose-950/70 text-xs font-medium text-rose-300 transition-colors"
                      >
                        Block
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Messages Stream */}
              <div
                className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5"
                onClick={() => {
                  if (reactionPickerMsgId) setReactionPickerMsgId(null);
                }}
              >
                {messagesLoading && messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
                    <Loader2 className="w-4 h-4 text-[var(--accent-primary)] animate-spin" />
                    <span>Loading messages...</span>
                  </div>
                ) : messagesError ? (
                  <div className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/30 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-rose-200">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{messagesError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMessagesRetryKey((k) => k + 1)}
                      className="px-3 py-1 rounded-lg bg-[var(--bg-card-elevated)] border border-rose-500/30 text-xs font-medium text-rose-200 hover:bg-rose-950 shrink-0"
                    >
                      Retry
                    </button>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-10">
                    {isGroupConv ? (
                      <div className="w-14 h-14 rounded-full bg-[var(--accent-tint)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-soft)]">
                        <Users className="w-7 h-7" />
                      </div>
                    ) : (
                      <OrbitAvatar src={otherAvatar} name={otherDisplayName} size="md" />
                    )}
                    <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                      {isGroupConv ? activeConv.groupName || 'Group Chat' : otherDisplayName}
                    </p>
                    {!isGroupConv && otherUsername && (
                      <p className="text-xs text-[var(--text-secondary)]">@{otherUsername}</p>
                    )}
                    <p className="mt-2 text-xs text-[var(--text-secondary)] max-w-xs">
                      Send text, photos, videos, voice notes, stickers, GIFs, or documents.
                    </p>
                  </div>
                ) : (
                  messages.map((msg, idx) => {
                    const mine = msg.senderId === currentUser.uid;
                    const msgType: ChatMessageType = msg.messageType || 'text';
                    const isPendingServerAck = !msg.createdAt;
                    const prevSender = idx > 0 ? messages[idx - 1].senderId : null;
                    const showSenderHeader = prevSender !== msg.senderId;
                    const senderMeta = getSenderMeta(msg.senderId);
                    const msgDate = msg.createdAt ? msg.createdAt.toDate() : null;
                    const isPinned = activeConv.pinnedMessageId === msg.id;
                    const isHighlighted = highlightedMsgId === msg.id;
                    const reactionEntries = Object.entries(msg.reactions || {}).filter(
                      ([, uids]) => Array.isArray(uids) && uids.length > 0
                    );

                    const readOthersCount = msg.readBy.filter(
                      (id) => id !== currentUser.uid
                    ).length;
                    const seenByOther = !isGroupConv
                      ? Boolean(otherId && msg.readBy.includes(otherId))
                      : readOthersCount > 0;

                    const isStickerOrGifCard =
                      msgType === 'sticker' || (msgType === 'gif' && Boolean(msg.gifId));

                    return (
                      <div
                        key={msg.id}
                        ref={(el) => {
                          msgRefs.current[msg.id] = el;
                        }}
                        className={`flex flex-col rounded-xl transition-colors ${
                          isHighlighted ? 'bg-[var(--accent-tint)] p-1.5 -m-1.5' : ''
                        } ${mine ? 'items-end' : 'items-start'}`}
                      >
                        {showSenderHeader && (
                          <button
                            type="button"
                            onClick={() => onOpenProfile(msg.senderId)}
                            className={`flex items-center gap-1.5 mb-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] ${
                              mine ? 'flex-row-reverse' : ''
                            }`}
                          >
                            <OrbitAvatar
                              src={senderMeta.avatarUrl}
                              name={senderMeta.displayName}
                              size="xs"
                              orbitRing={false}
                            />
                            <span>{mine ? 'You' : senderMeta.displayName}</span>
                          </button>
                        )}

                        <div
                          className={`group relative flex items-end gap-1.5 max-w-[92%] sm:max-w-[78%] ${
                            mine ? 'flex-row' : 'flex-row-reverse'
                          }`}
                        >
                          {/* Action Bar */}
                          <div className="relative flex items-center gap-0.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                            <button
                              type="button"
                              aria-label="React to message"
                              title="React"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactionPickerMsgId((prev) => (prev === msg.id ? null : msg.id));
                              }}
                              className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--accent-soft)] hover:bg-[var(--hover-background)]"
                            >
                              <SmilePlus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Reply to message"
                              title="Reply"
                              onClick={() => {
                                setEditingMsg(null);
                                setReplyingTo({
                                  id: msg.id,
                                  text: formatMessagePreview(msgType, msg.text, msg.mediaName),
                                  senderName: senderMeta.displayName,
                                });
                                inputRef.current?.focus();
                              }}
                              className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--accent-soft)] hover:bg-[var(--hover-background)]"
                            >
                              <Reply className="w-3.5 h-3.5" />
                            </button>
                            {msgType !== 'snap' && (
                              <button
                                type="button"
                                aria-label="Forward message"
                                title="Forward"
                                onClick={() =>
                                  setForwardTargetMsg({
                                    message: msg,
                                    senderName: senderMeta.displayName,
                                  })
                                }
                                className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--accent-soft)] hover:bg-[var(--hover-background)]"
                              >
                                <Forward className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {(msg.text || msg.mediaName) && (
                              <button
                                type="button"
                                aria-label="Copy message"
                                title="Copy"
                                onClick={() => void handleCopyText(msg)}
                                className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--accent-soft)] hover:bg-[var(--hover-background)]"
                              >
                                {copiedId === msg.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                            {canManagePins && (
                              <button
                                type="button"
                                aria-label={isPinned ? 'Unpin message' : 'Pin message'}
                                title={isPinned ? 'Unpin' : 'Pin'}
                                onClick={() =>
                                  isPinned
                                    ? void unpinMessage(activeConv.id)
                                    : void pinMessage(activeConv.id, msg, currentUser.uid)
                                }
                                className={`p-1 rounded hover:bg-[var(--hover-background)] ${
                                  isPinned ? 'text-[var(--accent-soft)]' : 'text-[var(--text-secondary)] hover:text-[var(--accent-soft)]'
                                }`}
                              >
                                <Pin className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {mine && msgType === 'text' && (
                              <button
                                type="button"
                                aria-label="Edit message"
                                title="Edit"
                                onClick={() => {
                                  setReplyingTo(null);
                                  setEditingMsg(msg);
                                  setMessageText(msg.text);
                                  inputRef.current?.focus();
                                }}
                                className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--accent-soft)] hover:bg-[var(--hover-background)]"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {mine && (
                              <button
                                type="button"
                                aria-label="Delete message"
                                title="Delete"
                                disabled={deletingId === msg.id}
                                onClick={() => void handleDeleteMessage(msg)}
                                className="p-1 rounded text-[var(--text-secondary)] hover:text-rose-400 hover:bg-[var(--hover-background)] disabled:opacity-40"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Quick Reaction Popover */}
                            {reactionPickerMsgId === msg.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`absolute bottom-8 z-20 bg-[var(--bg-card-elevated)] border border-[var(--border-strong)] rounded-full px-2 py-1 shadow-xl flex items-center gap-1 ${
                                  mine ? 'right-0' : 'left-0'
                                }`}
                              >
                                {QUICK_REACTION_EMOJIS.map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => {
                                      setReactionPickerMsgId(null);
                                      void toggleMessageReaction(
                                        activeConv.id,
                                        msg.id,
                                        emoji,
                                        currentUser.uid,
                                        msg.reactions
                                      );
                                    }}
                                    className="w-7 h-7 rounded-full hover:bg-[var(--accent-tint-strong)] flex items-center justify-center text-base transition-transform hover:scale-110"
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Bubble Content */}
                          <div
                            className={
                              isStickerOrGifCard
                                ? 'space-y-1'
                                : `px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
                                    mine
                                      ? 'bg-gradient-to-br from-[var(--accent-primary)] to-[var(--accent-secondary)] text-white rounded-br-sm shadow-[0_6px_18px_-6px_rgba(244,63,142,0.45)]'
                                      : 'bg-[var(--hover-background)] border border-[var(--border-color)] text-[var(--text-primary)] rounded-bl-sm'
                                  }`
                            }
                          >
                            {msg.isForwarded && (
                              <p
                                className={`text-[10px] font-medium italic mb-1 flex items-center gap-1 ${
                                  isStickerOrGifCard
                                    ? 'text-[var(--text-secondary)]'
                                    : mine
                                      ? 'text-white/80'
                                      : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                <Forward className="w-3 h-3" />
                                <span>
                                  Forwarded{msg.forwardedFromName ? ` from ${msg.forwardedFromName}` : ''}
                                </span>
                              </p>
                            )}

                            {msg.replyToText && (
                              <button
                                type="button"
                                onClick={() => msg.replyToId && jumpToMessage(msg.replyToId)}
                                className={`w-full text-left mb-2 px-2.5 py-1.5 rounded-lg text-xs border-l-2 ${
                                  isStickerOrGifCard
                                    ? 'bg-[var(--hover-background)] border-[var(--accent-primary)] text-[var(--text-secondary)]'
                                    : mine
                                      ? 'bg-black/20 border-white/60 text-white/90'
                                      : 'bg-[var(--bg-sidebar)] border-[var(--accent-primary)] text-[var(--text-secondary)]'
                                }`}
                              >
                                <p className="font-semibold text-[10px] mb-0.5 text-white">
                                  {msg.replyToSenderName || 'Reply'}
                                </p>
                                <p className="line-clamp-2">{msg.replyToText}</p>
                              </button>
                            )}

                            {msgType === 'sticker' && <OrbitStickerBubble stickerId={msg.stickerId} />}

                            {msgType === 'gif' &&
                              (msg.gifId ? (
                                <OrbitGifCard
                                  gifId={msg.gifId}
                                  customCaption={msg.text}
                                />
                              ) : msg.mediaUrl ? (
                                <AuthenticatedChatImage
                                  mediaUrl={msg.mediaUrl}
                                  alt={msg.mediaName || 'GIF'}
                                  onOpenPreview={(resolvedUrl) =>
                                    setLightboxPreview({
                                      resolvedUrl,
                                      mediaUrl: msg.mediaUrl!,
                                      fileName: msg.mediaName || 'orbit.gif',
                                    })
                                  }
                                />
                              ) : null)}

                            {msgType === 'image' && msg.mediaUrl && (
                              <div className="space-y-2">
                                <AuthenticatedChatImage
                                  mediaUrl={msg.mediaUrl}
                                  alt={msg.mediaName || 'Shared photo'}
                                  onOpenPreview={(resolvedUrl) =>
                                    setLightboxPreview({
                                      resolvedUrl,
                                      mediaUrl: msg.mediaUrl!,
                                      fileName: msg.mediaName || 'photo.jpg',
                                    })
                                  }
                                />
                                {msg.text && <p className="whitespace-pre-wrap">{msg.text}</p>}
                              </div>
                            )}

                            {msgType === 'video' && msg.mediaUrl && (
                              <div className="space-y-2">
                                <AuthenticatedChatVideo mediaUrl={msg.mediaUrl} />
                                {msg.text && <p className="whitespace-pre-wrap">{msg.text}</p>}
                              </div>
                            )}

                            {msgType === 'document' && msg.mediaUrl && (
                              <div className="space-y-2">
                                <AuthenticatedDocumentCard
                                  mediaUrl={msg.mediaUrl}
                                  fileName={msg.mediaName || 'document'}
                                  fileSize={msg.mediaSize || 0}
                                  mimeType={msg.mediaMimeType || ''}
                                  mine={mine}
                                />
                                {msg.text && <p className="whitespace-pre-wrap">{msg.text}</p>}
                              </div>
                            )}

                            {msgType === 'voice' && msg.mediaUrl && (
                              <AuthenticatedVoicePlayer
                                mediaUrl={msg.mediaUrl}
                                durationSec={msg.mediaDurationSec || 0}
                                fileName={msg.mediaName || 'voice-note.webm'}
                                mine={mine}
                              />
                            )}

                            {msgType === 'text' && (
                              <p className="whitespace-pre-wrap">{msg.text}</p>
                            )}

                            {msgType === 'snap' && (() => {
                              const isExpired = Boolean(
                                msg.snapExpired ||
                                  !msg.mediaUrl ||
                                  (msg.snapExpiresAt &&
                                    typeof msg.snapExpiresAt.toMillis === 'function' &&
                                    msg.snapExpiresAt.toMillis() <= Date.now())
                              );
                              const openedByViewer = Boolean(
                                msg.snapOpenedBy?.includes(currentUser.uid)
                              );
                              const openedByAnyone = Boolean(
                                msg.snapOpenedBy && msg.snapOpenedBy.some((u) => u !== msg.senderId)
                              );
                              const hasScreenshot = Boolean(
                                msg.snapScreenshotBy && msg.snapScreenshotBy.length > 0
                              );
                              const canOpen =
                                !isExpired &&
                                (mine ||
                                  !openedByViewer ||
                                  msg.snapViewMode === 'timed_24h');

                              return (
                                <div className="space-y-1.5 min-w-[195px]">
                                  <button
                                    type="button"
                                    disabled={!canOpen}
                                    onClick={() => canOpen && setActiveSnapMsg(msg)}
                                    className={`w-full rounded-xl px-3 py-2.5 flex items-center gap-2.5 text-left transition-all ${
                                      canOpen
                                        ? mine
                                          ? 'bg-black/20 hover:bg-black/30 text-white'
                                          : 'bg-[var(--accent-tint)] hover:bg-[var(--accent-tint-strong)] text-white border border-[var(--accent-border)]'
                                        : mine
                                          ? 'bg-black/15 text-white/75 cursor-default'
                                          : 'bg-[var(--bg-sidebar)] text-[var(--text-secondary)] cursor-default'
                                    }`}
                                  >
                                    <div className="shrink-0 w-8 h-8 rounded-lg bg-[var(--accent-tint)] flex items-center justify-center">
                                      <Camera className="w-4 h-4 text-[var(--accent-soft)]" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-bold flex items-center gap-1">
                                        {isExpired ? (
                                          <span>
                                            {mine ? 'Snap Opened & Expired' : 'Opened Snap'}
                                          </span>
                                        ) : mine ? (
                                          <span>
                                            {openedByAnyone ? 'Opened Snap' : 'Delivered Snap'}
                                          </span>
                                        ) : openedByViewer ? (
                                          <span>24h Snap · Tap to view</span>
                                        ) : (
                                          <span className="text-[var(--accent-soft)]">
                                            New Snap · Tap to view
                                          </span>
                                        )}
                                      </p>
                                      <p
                                        className={`text-[10px] inline-flex items-center gap-1 mt-0.5 ${
                                          mine ? 'text-white/80' : 'text-[var(--text-secondary)]'
                                        }`}
                                      >
                                        {msg.snapViewMode === 'once' ? (
                                          <>
                                            <Flame className="w-3 h-3" />
                                            <span>
                                              {isExpired ? 'Disappeared' : 'View once'}
                                            </span>
                                          </>
                                        ) : (
                                          <>
                                            <Clock className="w-3 h-3" />
                                            <span>
                                              {isExpired ? 'Expired' : '24h Snap'}
                                            </span>
                                          </>
                                        )}
                                        <span>·</span>
                                        <span>
                                          {msg.snapMediaKind === 'video' ? 'Video' : 'Photo'}
                                        </span>
                                      </p>
                                    </div>
                                    {canOpen && (
                                      <Eye
                                        className={`w-4 h-4 shrink-0 ${
                                          mine ? 'text-white/85' : 'text-[var(--accent-soft)]'
                                        }`}
                                      />
                                    )}
                                  </button>

                                  {hasScreenshot && (
                                    <div
                                      className={`px-2 py-1 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1 ${
                                        mine
                                          ? 'bg-amber-400/25 text-amber-100'
                                          : 'bg-amber-500/20 text-amber-300'
                                      }`}
                                    >
                                      <ShieldAlert className="w-3 h-3" />
                                      <span>Screenshot detected</span>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </div>

                        {/* Emoji Reactions Row */}
                        {reactionEntries.length > 0 && (
                          <div
                            className={`mt-1 flex flex-wrap gap-1 ${
                              mine ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            {reactionEntries.map(([emoji, uids]) => {
                              const reacted = uids.includes(currentUser.uid);
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() =>
                                    void toggleMessageReaction(
                                      activeConv.id,
                                      msg.id,
                                      emoji,
                                      currentUser.uid,
                                      msg.reactions
                                    )
                                  }
                                  className={`px-1.5 py-0.5 rounded-full text-[11px] border inline-flex items-center gap-1 transition-colors ${
                                    reacted
                                      ? 'bg-[var(--accent-tint-strong)] border-[var(--accent-border)] text-[var(--accent-soft)] font-semibold'
                                      : 'bg-[var(--input-background)] border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--hover-background)]'
                                  }`}
                                >
                                  <span>{emoji}</span>
                                  <span className="tabular-nums">{uids.length}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Timestamp, Edited & Read Receipt */}
                        <div
                          className="mt-1 flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)]"
                          title={msgDate ? msgDate.toLocaleString() : 'Sending'}
                        >
                          {isPinned && <Pin className="w-2.5 h-2.5 text-[var(--accent-soft)]" />}
                          <span>{formatMessageClock(msgDate)}</span>
                          {msg.editedAt && <span className="italic">(edited)</span>}
                          {mine &&
                            (isPendingServerAck ? (
                              <Clock className="w-3 h-3" aria-label="Sending" />
                            ) : seenByOther ? (
                              <span className="inline-flex items-center gap-0.5 text-[var(--accent-soft)]">
                                <CheckCheck className="w-3.5 h-3.5" aria-label="Read" />
                                <span>
                                  {isGroupConv ? `Read by ${readOthersCount}` : 'Read'}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5">
                                <Check className="w-3 h-3" aria-label="Delivered" />
                                <span>Delivered</span>
                              </span>
                            ))}
                        </div>
                      </div>
                    );
                  })
                )}

                {typingText && (
                  <div className="flex items-center gap-2 text-xs text-[var(--accent-soft)] px-2 py-1">
                    <span className="inline-flex gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] animate-bounce [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] animate-bounce [animation-delay:300ms]" />
                    </span>
                    <span className="font-medium">{typingText}</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Composer Popover Drawers (Emoji / Stickers & GIFs / Attachments) */}
              {composerDrawer !== 'none' && !composerDisabled && (
                <div className="bg-[var(--bg-card)] border-t border-[var(--border-color)] p-3 shrink-0">
                  {composerDrawer === 'emoji' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 overflow-x-auto">
                          {EMOJI_CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setEmojiCategory(cat.id)}
                              className={`px-2.5 py-1 rounded-xl text-xs font-medium shrink-0 ${
                                emojiCategory === cat.id
                                  ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                                  : 'text-[var(--text-secondary)] hover:bg-[var(--subtle-overlay-strong)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setComposerDrawer('none')}
                          className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          aria-label="Close emoji picker"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-8 sm:grid-cols-10 gap-1 max-h-40 overflow-y-auto">
                        {activeEmojiList.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              setMessageText((prev) => `${prev}${emoji}`);
                              inputRef.current?.focus();
                            }}
                            className="h-9 rounded-lg hover:bg-[var(--accent-tint-strong)] text-xl flex items-center justify-center transition-transform active:scale-90"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {composerDrawer === 'sticker-gif' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-color)]">
                          <button
                            type="button"
                            onClick={() => setStickerGifTab('stickers')}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                              stickerGifTab === 'stickers'
                                ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Stickers
                          </button>
                          <button
                            type="button"
                            onClick={() => setStickerGifTab('gifs')}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                              stickerGifTab === 'gifs'
                                ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            GIFs &amp; Memes
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setComposerDrawer('none')}
                          className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          aria-label="Close sticker and GIF picker"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {stickerGifTab === 'stickers' ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1 overflow-x-auto">
                            {STICKER_CATEGORIES.map((cat) => (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setStickerCategory(cat)}
                                className={`px-2.5 py-1 rounded-xl text-[11px] font-medium shrink-0 ${
                                  stickerCategory === cat
                                    ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                                    : 'text-[var(--text-secondary)] hover:bg-[var(--subtle-overlay-strong)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {cat}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-4 gap-2 max-h-44 overflow-y-auto">
                            {ORBIT_STICKERS.filter((s) => s.category === stickerCategory).map(
                              (sticker) => (
                                <OrbitStickerPreviewTile
                                  key={sticker.id}
                                  sticker={sticker}
                                  onSelect={(s) => void handleSendSticker(s)}
                                />
                              )
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={gifSearch}
                              onChange={(e) => setGifSearch(e.target.value)}
                              placeholder="Search GIFs or memes..."
                              className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card-elevated)] text-xs text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                            />
                            <input
                              type="text"
                              maxLength={40}
                              value={customMemeCaption}
                              onChange={(e) => setCustomMemeCaption(e.target.value)}
                              placeholder="Custom meme caption..."
                              className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card-elevated)] text-xs text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => gifUploadInputRef.current?.click()}
                              className="px-2.5 py-1.5 rounded-xl bg-[var(--accent-tint-strong)] text-[var(--accent-soft)] text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--accent-primary)] hover:text-[var(--button-primary-text)] transition-colors"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              Upload GIF
                            </button>
                          </div>
                          {!gifSearch.trim() && (
                            <div className="flex items-center gap-1 overflow-x-auto">
                              {GIF_CATEGORIES.map((cat) => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => setGifCategory(cat)}
                                  className={`px-2.5 py-1 rounded-xl text-[11px] font-medium shrink-0 ${
                                    gifCategory === cat
                                      ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                                      : 'text-[var(--text-secondary)] hover:bg-[var(--subtle-overlay-strong)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  {cat}
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto">
                            {filteredGifs.length === 0 ? (
                              <p className="col-span-full text-center text-xs text-[var(--text-secondary)] py-4">
                                No matching GIFs found. Try another keyword or upload a .gif file.
                              </p>
                            ) : (
                              filteredGifs.map((gif) => (
                                <OrbitGifPickerTile
                                  key={gif.id}
                                  gif={gif}
                                  onSelect={(g) => void handleSendGif(g)}
                                />
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {composerDrawer === 'attach' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => photoVideoInputRef.current?.click()}
                          className="px-3.5 py-2 rounded-xl border border-[var(--border-strong)] hover:border-[var(--accent-primary)] bg-[var(--bg-card-elevated)] hover:bg-[var(--accent-tint)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-2 transition-colors"
                        >
                          <ImageIcon className="w-4 h-4 text-[var(--accent-soft)]" />
                          <span>Photo or Video</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => docInputRef.current?.click()}
                          className="px-3.5 py-2 rounded-xl border border-[var(--border-strong)] hover:border-[var(--accent-primary)] bg-[var(--bg-card-elevated)] hover:bg-[var(--accent-tint)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-2 transition-colors"
                        >
                          <FileText className="w-4 h-4 text-[var(--accent-soft)]" />
                          <span>Document / File (PDF, DOCX, XLSX...)</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setComposerDrawer('none')}
                        className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        aria-label="Close attachment menu"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Context Banners: Upload Progress, Retry, Pending Attachment, Reply/Edit, Errors */}
              {(replyingTo ||
                editingMsg ||
                pendingAttachment ||
                uploadProgress !== null ||
                failedUpload ||
                sendError ||
                composerDisabled) && (
                <div className="px-3.5 pt-2.5 bg-[var(--bg-card)] border-t border-[var(--border-color)] space-y-2 shrink-0">
                  {sendError && (
                    <div className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-500/35 text-xs text-rose-200 flex items-center justify-between gap-2">
                      <span>{sendError}</span>
                      <button
                        type="button"
                        onClick={() => setSendError('')}
                        aria-label="Dismiss error"
                        className="text-rose-300 hover:text-[var(--text-primary)]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {isOtherBlocked && (
                    <div className="px-3 py-2 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-color)] text-xs text-[var(--text-secondary)]">
                      You have blocked this account. Unblock them in Settings to send messages.
                    </div>
                  )}

                  {isMessagingRestrictedByAdmin && (
                    <div className="px-3 py-2 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-color)] text-xs text-[var(--text-secondary)]">
                      Only group admins can send messages in this group right now.
                    </div>
                  )}

                  {uploadProgress !== null && (
                    <div className="px-3 py-2 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-color)] space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-[var(--text-primary)]">
                        <span className="font-medium">Uploading media...</span>
                        <span className="tabular-nums font-semibold text-[var(--accent-soft)]">
                          {uploadProgress}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[var(--accent-primary)] to-[var(--accent-secondary)] transition-all"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {failedUpload && (
                    <div className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-500/35 text-xs text-rose-200 flex items-center justify-between gap-2">
                      <span className="truncate">{failedUpload.error}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void runChatFileUpload(
                              failedUpload.file,
                              failedUpload.category,
                              failedUpload.durationSec
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-[var(--bg-card-elevated)] border border-rose-500/35 text-rose-200 font-semibold hover:bg-rose-950"
                        >
                          Retry Upload
                        </button>
                        <button
                          type="button"
                          onClick={() => setFailedUpload(null)}
                          aria-label="Dismiss failed upload"
                          className="p-1 text-rose-300"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {pendingAttachment && (
                    <div className="px-3 py-2 rounded-xl bg-[var(--accent-tint)] border border-[var(--accent-border)] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--accent-soft)] truncate">
                          Ready to send: {pendingAttachment.upload.fileName}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {pendingAttachment.messageType.toUpperCase()} ·{' '}
                          {formatFileSize(pendingAttachment.upload.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingAttachment(null)}
                        aria-label="Remove attachment"
                        className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {editingMsg && (
                    <div className="px-3 py-2 rounded-xl bg-[var(--accent-tint)] border-l-2 border-[var(--accent-primary)] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[var(--accent-soft)]">
                          Editing message
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">{editingMsg.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMsg(null);
                          setMessageText('');
                        }}
                        aria-label="Cancel edit"
                        className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {replyingTo && !editingMsg && (
                    <div className="px-3 py-2 rounded-xl bg-[var(--bg-card-elevated)] border-l-2 border-[var(--accent-primary)] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[var(--accent-soft)]">
                          Replying to {replyingTo.senderName}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">{replyingTo.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyingTo(null)}
                        aria-label="Cancel reply"
                        className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Hidden File Inputs */}
              <input
                ref={photoVideoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,video/mp4,video/webm,video/quicktime,video/x-m4v,video/3gpp,.mov,.m4v,.3gp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void runChatFileUpload(file);
                }}
              />
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void runChatFileUpload(file, 'document');
                }}
              />
              <input
                ref={gifUploadInputRef}
                type="file"
                accept="image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void runChatFileUpload(file, 'image');
                }}
              />

              {/* Voice Recording Bar or Standard Composer */}
              {isRecording ? (
                <div className="p-3 bg-[var(--bg-card)] border-t border-[var(--border-color)] flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-rose-400">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                    <span>Recording voice note...</span>
                    <span className="tabular-nums text-xs text-[var(--text-primary)]">
                      {formatDurationClock(recordingSeconds)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording(true)}
                      className="px-3 py-2 rounded-xl border border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] hover:text-rose-400"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording(false)}
                      className="px-3.5 py-2 rounded-xl orbit-gradient-btn text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      Stop &amp; Send
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSend}
                  className="p-2.5 sm:p-3.5 bg-[var(--bg-card)] border-t border-[var(--border-color)] flex items-center gap-1.5 sm:gap-2 shrink-0"
                >
                  <button
                    type="button"
                    disabled={composerDisabled || Boolean(editingMsg)}
                    aria-label="Emoji picker"
                    title="Emojis"
                    onClick={() =>
                      setComposerDrawer((d) => (d === 'emoji' ? 'none' : 'emoji'))
                    }
                    className={`p-2 rounded-xl transition-colors shrink-0 disabled:opacity-40 ${
                      composerDrawer === 'emoji'
                        ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--accent-soft)] hover:bg-[var(--subtle-overlay-strong)]'
                    }`}
                  >
                    <Smile className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  <button
                    type="button"
                    disabled={composerDisabled || Boolean(editingMsg)}
                    aria-label="Stickers and GIFs"
                    title="Stickers & GIFs"
                    onClick={() =>
                      setComposerDrawer((d) =>
                        d === 'sticker-gif' ? 'none' : 'sticker-gif'
                      )
                    }
                    className={`p-2 rounded-xl transition-colors shrink-0 disabled:opacity-40 ${
                      composerDrawer === 'sticker-gif'
                        ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--accent-soft)] hover:bg-[var(--subtle-overlay-strong)]'
                    }`}
                  >
                    <Sticker className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  <button
                    type="button"
                    disabled={composerDisabled || Boolean(editingMsg) || uploadProgress !== null}
                    aria-label="Attach photo, video, or document"
                    title="Attach file"
                    onClick={() =>
                      setComposerDrawer((d) => (d === 'attach' ? 'none' : 'attach'))
                    }
                    className={`p-2 rounded-xl transition-colors shrink-0 disabled:opacity-40 ${
                      composerDrawer === 'attach'
                        ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--accent-soft)] hover:bg-[var(--subtle-overlay-strong)]'
                    }`}
                  >
                    <Paperclip className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  <input
                    ref={inputRef}
                    type="text"
                    maxLength={VALIDATION_LIMITS.MESSAGE_TEXT_MAX}
                    disabled={composerDisabled}
                    value={messageText}
                    onChange={(e) => {
                      setMessageText(e.target.value);
                      if (!editingMsg) triggerTypingUpdate(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setEditingMsg(null);
                        setReplyingTo(null);
                        setComposerDrawer('none');
                      }
                    }}
                    placeholder={
                      isMessagingRestrictedByAdmin
                        ? 'Only admins can send messages'
                        : isOtherBlocked
                          ? 'Messaging disabled'
                          : editingMsg
                            ? 'Edit your message...'
                            : pendingAttachment
                              ? 'Add a caption (optional)...'
                              : 'Write a message...'
                    }
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card-elevated)] text-sm text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-60"
                  />

                  <button
                    type="button"
                    disabled={composerDisabled || Boolean(editingMsg) || uploadProgress !== null}
                    aria-label="Record voice message"
                    title="Record voice note"
                    onClick={() => void startVoiceRecording()}
                    className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--accent-soft)] hover:bg-[var(--subtle-overlay-strong)] shrink-0 disabled:opacity-40 transition-colors"
                  >
                    <Mic className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  <button
                    type="submit"
                    disabled={
                      sending ||
                      composerDisabled ||
                      uploadProgress !== null ||
                      (!messageText.trim() && !pendingAttachment)
                    }
                    className="px-3 sm:px-4 py-2 rounded-xl orbit-gradient-btn text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span className="hidden sm:inline">
                      {editingMsg ? 'Save' : sending ? 'Sending...' : 'Send'}
                    </span>
                  </button>
                </form>
              )}
            </>
          )}
        </div>

        {/* Shared Media & Files Drawer */}
        {activeConv && (
          <ChatMediaDrawer
            open={showMediaDrawer}
            messages={messages}
            onClose={() => setShowMediaDrawer(false)}
            onOpenImagePreview={(resolvedUrl, mediaUrl, fileName) =>
              setLightboxPreview({ resolvedUrl, mediaUrl, fileName })
            }
          />
        )}
      </div>

      {/* Modals */}
      <CreateGroupModal
        open={showCreateGroupModal}
        currentUser={currentUser}
        allUsers={allUsers}
        blockedUserIds={blockedUserIds}
        onClose={() => setShowCreateGroupModal(false)}
        onCreated={(conv) => {
          onConversationOpened?.(conv);
          onSelectConversation(conv.id);
        }}
      />

      {activeConv && isGroupConv && (
        <GroupInfoModal
          open={showGroupInfoModal}
          conversation={activeConv}
          currentUser={currentUser}
          allUsers={allUsers}
          presenceMap={presenceMap}
          onClose={() => setShowGroupInfoModal(false)}
          onOpenProfile={onOpenProfile}
          onLeftGroup={() => onSelectConversation(null)}
        />
      )}

      <ForwardMessageModal
        message={forwardTargetMsg?.message || null}
        senderName={forwardTargetMsg?.senderName || 'ORBIT Member'}
        currentUser={currentUser}
        allUsers={allUsers}
        conversations={inboxConversations}
        onClose={() => setForwardTargetMsg(null)}
        onForwarded={(targetConv) => {
          onConversationOpened?.(targetConv);
          onSelectConversation(targetConv.id);
        }}
      />

      <MediaLightboxModal
        preview={lightboxPreview}
        onClose={() => setLightboxPreview(null)}
      />

      {activeConv && (
        <SnapViewerModal
          open={Boolean(activeSnapMsg)}
          conversationId={activeConv.id}
          message={
            activeSnapMsg
              ? messages.find((m) => m.id === activeSnapMsg.id) || activeSnapMsg
              : null
          }
          currentUser={currentUser}
          senderName={
            activeSnapMsg
              ? getSenderMeta(activeSnapMsg.senderId).displayName
              : 'ORBIT Member'
          }
          senderAvatar={
            activeSnapMsg
              ? getSenderMeta(activeSnapMsg.senderId).avatarUrl
              : ''
          }
          onClose={() => setActiveSnapMsg(null)}
          onReportSnap={(snapMsg) => {
            const meta = getSenderMeta(snapMsg.senderId);
            setActiveSnapMsg(null);
            onReportUser(snapMsg.senderId, `${meta.displayName} (@${meta.username})`);
          }}
        />
      )}
    </div>
  );
}
