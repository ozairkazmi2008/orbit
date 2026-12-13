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
  MessageSquarePlus,
  Mic,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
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
import { EmptyState, OrbitAvatar, OrbitItCameraLogo } from './OrbitBrand';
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
  blockedUserIds: Set<string>;
  onReportUser: (targetUid: string, label: string) => void;
  onOpenProfile: (uid: string) => void;
}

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
  blockedUserIds,
  onReportUser,
  onOpenProfile,
}: MessagesViewProps) {
  const [convSearch, setConvSearch] = React.useState('');
  const [inboxFilter, setInboxFilter] = React.useState<InboxFilter>('all');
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
      const ta = a.lastMessageAt ? a.lastMessageAt.toMillis() : 0;
      const tb = b.lastMessageAt ? b.lastMessageAt.toMillis() : 0;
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
    if (!selectedConversationId) {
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
  }, [selectedConversationId, inboxConversations, currentUser.uid]);

  // Fetch peer user profile for DM if not in cached allUsers
  React.useEffect(() => {
    if (!otherId || cachedOtherUser) {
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
  }, [otherId, cachedOtherUser]);

  // Subscribe to presence for visible DM peers and active conversation participants
  const trackedPresenceUids = React.useMemo(() => {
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
  }, [activeConv, inboxConversations, currentUser.uid]);

  const trackedPresenceKey = trackedPresenceUids.join(',');
  React.useEffect(() => {
    if (!trackedPresenceKey) return;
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
    if (!activeConv || currentUnreadForActive <= 0) return;
    void markConversationRead(activeConv, currentUser.uid);
  }, [activeConv, currentUnreadForActive, currentUser.uid]);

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

    if (!activeConv) {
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
  }, [activeConv?.id, currentUser.uid, messagesRetryKey]);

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
    if (!showNewPicker) return;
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
  }, [showNewPicker, userSearch]);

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
      setShowNewPicker(false);
      setUserSearch('');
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

  const visibleConversations = inboxConversations.filter((conv) => {
    const isGroup = conv.type === 'group';
    if (inboxFilter === 'direct' && isGroup) return false;
    if (inboxFilter === 'group' && !isGroup) return false;

    const term = convSearch.trim().toLowerCase();
    if (isGroup) {
      if (!term) return true;
      return (
        (conv.groupName || '').toLowerCase().includes(term) ||
        conv.lastMessageText.toLowerCase().includes(term)
      );
    }

    const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
    if (blockedUserIds.has(peerId)) return false;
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

  const typingText = React.useMemo(() => {
    if (typingUsers.length === 0) return '';
    if (typingUsers.length === 1) return `${typingUsers[0].displayName} is typing...`;
    if (typingUsers.length === 2) {
      return `${typingUsers[0].displayName} and ${typingUsers[1].displayName} are typing...`;
    }
    return `${typingUsers[0].displayName} and ${typingUsers.length - 1} others are typing...`;
  }, [typingUsers]);

  return (
    <div className="bg-white border border-[#EDE1E3] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-10.5rem)] min-h-[560px] max-h-[800px] shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
      {/* Left Conversation Inbox */}
      <div
        className={`md:col-span-5 lg:col-span-4 border-b md:border-b-0 md:border-r border-[#EDE1E3] flex-col min-h-0 ${
          hasSelectedThread ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-3.5 sm:p-4 border-b border-[#EDE1E3] flex items-center justify-between gap-2 shrink-0">
          <h1 className="font-display text-lg font-bold text-[#1B1718]">Messages</h1>
          <div className="flex items-center gap-1.5">
            {onRefreshConversations && (
              <button
                type="button"
                aria-label="Refresh conversations"
                title="Refresh inbox"
                disabled={refreshingInbox}
                onClick={() => void handleManualInboxRefresh()}
                className="p-1.5 rounded-xl border border-[#EDE1E3] text-[#6E6265] hover:text-[#D85465] hover:bg-[#FDF5F6] disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingInbox ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCreateGroupModal(true)}
              title="Create group chat"
              className="px-2.5 py-1.5 rounded-xl border border-[#EDE1E3] hover:border-[#D85465] hover:bg-[#FCEAEA] text-[#1B1718] hover:text-[#C24253] text-xs font-medium inline-flex items-center gap-1 transition-colors"
            >
              <Users className="w-3.5 h-3.5" />
              Group
            </button>
            <button
              type="button"
              onClick={() => {
                setShowNewPicker((v) => !v);
                setPickerError('');
              }}
              className="px-2.5 py-1.5 rounded-xl bg-[#FCEAEA] hover:bg-[#D85465] text-[#C24253] hover:text-white text-xs font-medium inline-flex items-center gap-1 transition-colors"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              New
            </button>
          </div>
        </div>

        <div className="p-3 border-b border-[#EDE1E3] space-y-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6E6265] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
              placeholder="Search chats & groups..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#EDE1E3] bg-[#FDF5F6] text-xs text-[#1B1718] placeholder:text-[#6E6265]/75 focus:bg-white focus:border-[#D85465] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-[#FDF5F6] border border-[#EDE1E3]">
            {([
              { id: 'all', label: 'All' },
              { id: 'direct', label: 'Direct' },
              { id: 'group', label: 'Groups' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInboxFilter(tab.id)}
                className={`py-1 rounded-lg text-[11px] font-medium transition-colors ${
                  inboxFilter === tab.id
                    ? 'bg-white text-[#C24253] shadow-xs'
                    : 'text-[#6E6265] hover:text-[#1B1718]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {showNewPicker && (
          <div className="p-3 border-b border-[#EDE1E3] bg-[#FDF5F6] space-y-2 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#1B1718]">Start a new message</span>
              <button
                type="button"
                onClick={() => setShowNewPicker(false)}
                className="p-0.5 text-[#6E6265] hover:text-[#1B1718]"
                aria-label="Close new message picker"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="relative">
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by name or @username..."
                className="w-full px-3 py-1.5 pr-7 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-xs text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none"
              />
              {searchingUsers && (
                <Loader2 className="w-3.5 h-3.5 text-[#D85465] animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
              )}
            </div>
            {pickerError && (
              <p className="text-[11px] text-red-600 leading-snug">{pickerError}</p>
            )}
            <div className="max-h-44 overflow-y-auto space-y-1">
              {pickerSourceUsers.length === 0 ? (
                <p className="text-[11px] text-[#6E6265] py-2 text-center">
                  {searchingUsers ? 'Searching people...' : 'No matching registered users found.'}
                </p>
              ) : (
                pickerSourceUsers.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    disabled={startingChatUid === u.uid}
                    onClick={() => void handleStartConversation(u)}
                    className="w-full flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-white text-left transition-colors disabled:opacity-60"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="xs" orbitRing={false} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1B1718] truncate">{u.displayName}</p>
                        <p className="text-[11px] text-[#6E6265] truncate">@{u.username}</p>
                      </div>
                    </div>
                    {startingChatUid === u.uid && (
                      <Loader2 className="w-3.5 h-3.5 text-[#D85465] animate-spin shrink-0" />
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-[#EDE1E3]">
          {conversationsError ? (
            <div className="p-4 m-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-2">
              <p>{conversationsError}</p>
              {onRefreshConversations && (
                <button
                  type="button"
                  onClick={() => void handleManualInboxRefresh()}
                  className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-700 font-medium hover:bg-red-100"
                >
                  Retry
                </button>
              )}
            </div>
          ) : conversationsLoading && visibleConversations.length === 0 ? (
            <div className="p-8 flex flex-col items-center justify-center gap-2 text-xs text-[#6E6265]">
              <Loader2 className="w-4 h-4 text-[#D85465] animate-spin" />
              <span>Loading conversations...</span>
            </div>
          ) : visibleConversations.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-sm font-medium text-[#1B1718]">No conversations found.</p>
              <p className="mt-1 text-xs text-[#6E6265]">
                Start a direct message or create a new Group chat above.
              </p>
            </div>
          ) : (
            visibleConversations.map((conv) => {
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

              let senderPrefix = '';
              if (conv.lastMessageText && conv.lastSenderId) {
                if (conv.lastSenderId === currentUser.uid) {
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
                : 'New conversation';

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConversation(conv.id)}
                  className={`w-full p-3.5 flex items-start gap-3 text-left transition-colors ${
                    selected ? 'bg-[#FCEAEA]/60' : 'hover:bg-[#FDF5F6]'
                  }`}
                >
                  <div className="relative shrink-0">
                    {isGroup && !avatar ? (
                      <div className="w-9 h-9 rounded-full bg-[#FCEAEA] border border-[#EDE1E3] flex items-center justify-center text-[#D85465]">
                        <Users className="w-4 h-4" />
                      </div>
                    ) : (
                      <OrbitAvatar src={avatar} name={title} size="sm" orbitRing={false} />
                    )}
                    {online && (
                      <span
                        title="Online"
                        className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#1B1718] truncate">{title}</p>
                      <span className="text-[10px] text-[#6E6265] shrink-0">
                        {formatRelativeTime(conv.lastMessageAt ? conv.lastMessageAt.toDate() : null)}
                      </span>
                    </div>
                    {subtitle && (
                      <p className="text-[11px] text-[#6E6265] truncate">{subtitle}</p>
                    )}
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p
                        className={`text-xs truncate ${
                          unread > 0 ? 'font-semibold text-[#1B1718]' : 'text-[#6E6265]'
                        }`}
                      >
                        {lastPreview}
                      </p>
                      {unread > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#D85465] text-white text-[10px] font-semibold tabular-nums shrink-0">
                          {unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Active Thread + Optional Media Drawer */}
      <div
        className={`relative md:col-span-7 lg:col-span-8 flex min-h-0 bg-[#FDF5F6]/50 ${
          hasSelectedThread ? 'flex' : 'hidden md:flex'
        }`}
      >
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8">
              {convAccessError ? (
                <div className="max-w-sm w-full bg-white border border-red-200 rounded-2xl p-5 text-center space-y-3">
                  <AlertCircle className="w-6 h-6 text-red-600 mx-auto" />
                  <p className="text-sm font-semibold text-[#1B1718]">Cannot open conversation</p>
                  <p className="text-xs text-[#6E6265]">{convAccessError}</p>
                  <button
                    type="button"
                    onClick={() => onSelectConversation(null)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#FDF5F6] border border-[#EDE1E3] text-xs font-medium text-[#1B1718]"
                  >
                    Back to inbox
                  </button>
                </div>
              ) : (
                <EmptyState
                  title="No conversation selected"
                  description="Choose a conversation, create a group chat, or start a new multimedia chat."
                />
              )}
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-3.5 sm:px-5 py-3 bg-white border-b border-[#EDE1E3] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    aria-label="Back to conversations"
                    onClick={() => onSelectConversation(null)}
                    className="md:hidden p-1.5 -ml-1 rounded-xl text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6]"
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
                        <div className="w-9 h-9 rounded-full bg-[#FCEAEA] border border-[#EDE1E3] flex items-center justify-center text-[#D85465] shrink-0">
                          <Users className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1B1718] truncate hover:text-[#C44556]">
                          {activeConv.groupName || 'Group Chat'}
                        </p>
                        <p className="text-xs text-[#6E6265] truncate">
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
                          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1B1718] truncate hover:text-[#C44556]">
                          {otherDisplayName}
                        </p>
                        <p className="text-xs text-[#6E6265] truncate">
                          {typingText ? (
                            <span className="text-[#C44556] font-medium">{typingText}</span>
                          ) : (
                            <>
                              {otherUsername ? `@${otherUsername} · ` : ''}
                              <span className={peerOnline ? 'text-emerald-600 font-medium' : ''}>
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
                        ? 'bg-[#FCEAEA] text-[#C24253]'
                        : 'text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6]'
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
                        ? 'bg-[#FCEAEA] text-[#C24253]'
                        : 'text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6]'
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
                      className="p-2 rounded-xl text-[#6E6265] hover:text-[#D85465] hover:bg-[#FDF5F6] transition-colors"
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
                        className="p-2 rounded-xl text-[#6E6265] hover:text-[#1B1718] hover:bg-[#FDF5F6] transition-colors"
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
                        className="p-2 rounded-xl text-[#6E6265] hover:text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <ShieldBan className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* In-Conversation Search Bar */}
              {showThreadSearch && (
                <div className="px-4 py-2 bg-[#FDF5F6] border-b border-[#EDE1E3] flex items-center gap-2 shrink-0">
                  <Search className="w-3.5 h-3.5 text-[#6E6265] shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={threadSearchQuery}
                    onChange={(e) => setThreadSearchQuery(e.target.value)}
                    placeholder="Search messages or filenames..."
                    className="flex-1 bg-transparent text-xs text-[#1B1718] focus:outline-none"
                  />
                  {threadSearchQuery.trim() && (
                    <span className="text-[11px] text-[#6E6265] tabular-nums shrink-0">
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
                        className="p-1 rounded hover:bg-white text-[#6E6265]"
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
                        className="p-1 rounded hover:bg-white text-[#6E6265]"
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
                    className="p-1 rounded hover:bg-white text-[#6E6265]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Pinned Message Banner */}
              {activeConv.pinnedMessageId && activeConv.pinnedMessagePreview && (
                <div className="px-4 py-2 bg-[#FCEAEA]/70 border-b border-[#EDE1E3] flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => jumpToMessage(activeConv.pinnedMessageId!)}
                    className="flex items-center gap-2 min-w-0 text-left flex-1"
                  >
                    <Pin className="w-3.5 h-3.5 text-[#D85465] shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#C24253] block">
                        Pinned Message
                      </span>
                      <p className="text-xs text-[#1B1718] truncate">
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
                      className="p-1 rounded text-[#C24253] hover:bg-white/70 shrink-0"
                    >
                      <PinOff className="w-3.5 h-3.5" />
                    </button>
                  )}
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
                  <div className="h-full flex items-center justify-center gap-2 text-xs text-[#6E6265]">
                    <Loader2 className="w-4 h-4 text-[#D85465] animate-spin" />
                    <span>Loading messages...</span>
                  </div>
                ) : messagesError ? (
                  <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-red-700">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{messagesError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMessagesRetryKey((k) => k + 1)}
                      className="px-3 py-1 rounded-lg bg-white border border-red-200 text-xs font-medium text-red-700 hover:bg-red-100 shrink-0"
                    >
                      Retry
                    </button>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-10">
                    {isGroupConv ? (
                      <div className="w-14 h-14 rounded-full bg-[#FCEAEA] flex items-center justify-center text-[#D85465]">
                        <Users className="w-7 h-7" />
                      </div>
                    ) : (
                      <OrbitAvatar src={otherAvatar} name={otherDisplayName} size="md" />
                    )}
                    <p className="mt-3 text-sm font-semibold text-[#1B1718]">
                      {isGroupConv ? activeConv.groupName || 'Group Chat' : otherDisplayName}
                    </p>
                    {!isGroupConv && otherUsername && (
                      <p className="text-xs text-[#6E6265]">@{otherUsername}</p>
                    )}
                    <p className="mt-2 text-xs text-[#6E6265] max-w-xs">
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
                          isHighlighted ? 'bg-[#FCEAEA]/70 p-1.5 -m-1.5' : ''
                        } ${mine ? 'items-end' : 'items-start'}`}
                      >
                        {showSenderHeader && (
                          <button
                            type="button"
                            onClick={() => onOpenProfile(msg.senderId)}
                            className={`flex items-center gap-1.5 mb-1 text-[11px] font-medium text-[#6E6265] hover:text-[#1B1718] ${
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
                              className="p-1 rounded text-[#6E6265] hover:text-[#D85465] hover:bg-white"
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
                              className="p-1 rounded text-[#6E6265] hover:text-[#D85465] hover:bg-white"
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
                                className="p-1 rounded text-[#6E6265] hover:text-[#D85465] hover:bg-white"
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
                                className="p-1 rounded text-[#6E6265] hover:text-[#D85465] hover:bg-white"
                              >
                                {copiedId === msg.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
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
                                className={`p-1 rounded hover:bg-white ${
                                  isPinned ? 'text-[#D85465]' : 'text-[#6E6265] hover:text-[#D85465]'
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
                                className="p-1 rounded text-[#6E6265] hover:text-[#D85465] hover:bg-white"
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
                                className="p-1 rounded text-[#6E6265] hover:text-red-600 hover:bg-white disabled:opacity-40"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Quick Reaction Popover */}
                            {reactionPickerMsgId === msg.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`absolute bottom-8 z-20 bg-white border border-[#EDE1E3] rounded-full px-2 py-1 shadow-lg flex items-center gap-1 ${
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
                                    className="w-7 h-7 rounded-full hover:bg-[#FCEAEA] flex items-center justify-center text-base transition-transform hover:scale-110"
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
                                      ? 'bg-[#D85465] text-white rounded-br-sm'
                                      : 'bg-white border border-[#EDE1E3] text-[#1B1718] rounded-bl-sm'
                                  }`
                            }
                          >
                            {msg.isForwarded && (
                              <p
                                className={`text-[10px] font-medium italic mb-1 flex items-center gap-1 ${
                                  isStickerOrGifCard
                                    ? 'text-[#6E6265]'
                                    : mine
                                      ? 'text-white/80'
                                      : 'text-[#6E6265]'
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
                                    ? 'bg-white border-[#D85465] text-[#6E6265]'
                                    : mine
                                      ? 'bg-white/15 border-white/60 text-white/90'
                                      : 'bg-[#FDF5F6] border-[#D85465] text-[#6E6265]'
                                }`}
                              >
                                <p className="font-semibold text-[10px] mb-0.5">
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
                                          ? 'bg-white/15 hover:bg-white/25 text-white'
                                          : 'bg-[#FCEAEA] hover:bg-[#FADADA] text-[#1B1718] border border-[#D85465]/25'
                                        : mine
                                          ? 'bg-white/10 text-white/75 cursor-default'
                                          : 'bg-[#FDF5F6] text-[#6E6265] cursor-default'
                                    }`}
                                  >
                                    <div className="shrink-0">
                                      <OrbitItCameraLogo size={32} animated={canOpen} />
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
                                          <span className="text-[#C24253]">
                                            New Snap · Tap to view
                                          </span>
                                        )}
                                      </p>
                                      <p
                                        className={`text-[10px] inline-flex items-center gap-1 mt-0.5 ${
                                          mine ? 'text-white/80' : 'text-[#6E6265]'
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
                                          mine ? 'text-white/85' : 'text-[#D85465]'
                                        }`}
                                      />
                                    )}
                                  </button>

                                  {hasScreenshot && (
                                    <div
                                      className={`px-2 py-1 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1 ${
                                        mine
                                          ? 'bg-amber-400/25 text-amber-100'
                                          : 'bg-amber-100 text-amber-800'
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
                                      ? 'bg-[#FCEAEA] border-[#D85465] text-[#C24253] font-semibold'
                                      : 'bg-white border-[#EDE1E3] text-[#1B1718] hover:bg-[#FDF5F6]'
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
                          className="mt-1 flex items-center gap-1.5 text-[10px] text-[#6E6265]"
                          title={msgDate ? msgDate.toLocaleString() : 'Sending'}
                        >
                          {isPinned && <Pin className="w-2.5 h-2.5 text-[#D85465]" />}
                          <span>{formatMessageClock(msgDate)}</span>
                          {msg.editedAt && <span className="italic">(edited)</span>}
                          {mine &&
                            (isPendingServerAck ? (
                              <Clock className="w-3 h-3" aria-label="Sending" />
                            ) : seenByOther ? (
                              <span className="inline-flex items-center gap-0.5 text-[#C44556]">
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
                  <div className="flex items-center gap-2 text-xs text-[#C44556] px-2 py-1">
                    <span className="inline-flex gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#D85465] animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#D85465] animate-bounce [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#D85465] animate-bounce [animation-delay:300ms]" />
                    </span>
                    <span className="font-medium">{typingText}</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Composer Popover Drawers (Emoji / Stickers & GIFs / Attachments) */}
              {composerDrawer !== 'none' && !composerDisabled && (
                <div className="bg-white border-t border-[#EDE1E3] p-3 shrink-0">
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
                                  ? 'bg-[#FCEAEA] text-[#C24253]'
                                  : 'text-[#6E6265] hover:bg-[#FDF5F6]'
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setComposerDrawer('none')}
                          className="p-1 text-[#6E6265] hover:text-[#1B1718]"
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
                            className="h-9 rounded-lg hover:bg-[#FCEAEA] text-xl flex items-center justify-center transition-transform active:scale-90"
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
                        <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[#FDF5F6] border border-[#EDE1E3]">
                          <button
                            type="button"
                            onClick={() => setStickerGifTab('stickers')}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                              stickerGifTab === 'stickers'
                                ? 'bg-white text-[#C24253] shadow-xs'
                                : 'text-[#6E6265]'
                            }`}
                          >
                            Stickers
                          </button>
                          <button
                            type="button"
                            onClick={() => setStickerGifTab('gifs')}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                              stickerGifTab === 'gifs'
                                ? 'bg-white text-[#C24253] shadow-xs'
                                : 'text-[#6E6265]'
                            }`}
                          >
                            GIFs &amp; Memes
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setComposerDrawer('none')}
                          className="p-1 text-[#6E6265] hover:text-[#1B1718]"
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
                                    ? 'bg-[#FCEAEA] text-[#C24253]'
                                    : 'text-[#6E6265] hover:bg-[#FDF5F6]'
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
                              className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-xl border border-[#EDE1E3] bg-[#FDF5F6] text-xs text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none"
                            />
                            <input
                              type="text"
                              maxLength={40}
                              value={customMemeCaption}
                              onChange={(e) => setCustomMemeCaption(e.target.value)}
                              placeholder="Custom meme caption..."
                              className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-xl border border-[#EDE1E3] bg-[#FDF5F6] text-xs text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => gifUploadInputRef.current?.click()}
                              className="px-2.5 py-1.5 rounded-xl bg-[#FCEAEA] text-[#C24253] text-xs font-medium inline-flex items-center gap-1 hover:bg-[#D85465] hover:text-white transition-colors"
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
                                      ? 'bg-[#FCEAEA] text-[#C24253]'
                                      : 'text-[#6E6265] hover:bg-[#FDF5F6]'
                                  }`}
                                >
                                  {cat}
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto">
                            {filteredGifs.length === 0 ? (
                              <p className="col-span-full text-center text-xs text-[#6E6265] py-4">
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
                          className="px-3.5 py-2 rounded-xl border border-[#EDE1E3] hover:border-[#D85465] bg-[#FDF5F6] hover:bg-[#FCEAEA] text-xs font-medium text-[#1B1718] inline-flex items-center gap-2 transition-colors"
                        >
                          <ImageIcon className="w-4 h-4 text-[#D85465]" />
                          <span>Photo or Video</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => docInputRef.current?.click()}
                          className="px-3.5 py-2 rounded-xl border border-[#EDE1E3] hover:border-[#D85465] bg-[#FDF5F6] hover:bg-[#FCEAEA] text-xs font-medium text-[#1B1718] inline-flex items-center gap-2 transition-colors"
                        >
                          <FileText className="w-4 h-4 text-[#D85465]" />
                          <span>Document / File (PDF, DOCX, XLSX...)</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setComposerDrawer('none')}
                        className="p-1 text-[#6E6265] hover:text-[#1B1718]"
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
                <div className="px-3.5 pt-2.5 bg-white border-t border-[#EDE1E3] space-y-2 shrink-0">
                  {sendError && (
                    <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
                      <span>{sendError}</span>
                      <button
                        type="button"
                        onClick={() => setSendError('')}
                        aria-label="Dismiss error"
                        className="text-red-600 hover:text-red-800"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {isOtherBlocked && (
                    <div className="px-3 py-2 rounded-xl bg-[#FDF5F6] border border-[#EDE1E3] text-xs text-[#6E6265]">
                      You have blocked this account. Unblock them in Settings to send messages.
                    </div>
                  )}

                  {isMessagingRestrictedByAdmin && (
                    <div className="px-3 py-2 rounded-xl bg-[#FDF5F6] border border-[#EDE1E3] text-xs text-[#6E6265]">
                      Only group admins can send messages in this group right now.
                    </div>
                  )}

                  {uploadProgress !== null && (
                    <div className="px-3 py-2 rounded-xl bg-[#FDF5F6] border border-[#EDE1E3] space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-[#1B1718]">
                        <span className="font-medium">Uploading media...</span>
                        <span className="tabular-nums font-semibold text-[#C24253]">
                          {uploadProgress}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#EDE1E3] overflow-hidden">
                        <div
                          className="h-full bg-[#D85465] transition-all"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {failedUpload && (
                    <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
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
                          className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-700 font-semibold hover:bg-red-100"
                        >
                          Retry Upload
                        </button>
                        <button
                          type="button"
                          onClick={() => setFailedUpload(null)}
                          aria-label="Dismiss failed upload"
                          className="p-1 text-red-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {pendingAttachment && (
                    <div className="px-3 py-2 rounded-xl bg-[#FCEAEA]/60 border border-[#EDE1E3] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#C24253] truncate">
                          Ready to send: {pendingAttachment.upload.fileName}
                        </p>
                        <p className="text-[11px] text-[#6E6265]">
                          {pendingAttachment.messageType.toUpperCase()} ·{' '}
                          {formatFileSize(pendingAttachment.upload.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingAttachment(null)}
                        aria-label="Remove attachment"
                        className="p-1 text-[#6E6265] hover:text-[#1B1718]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {editingMsg && (
                    <div className="px-3 py-2 rounded-xl bg-[#FCEAEA]/60 border-l-2 border-[#D85465] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#C24253]">
                          Editing message
                        </p>
                        <p className="text-xs text-[#6E6265] truncate">{editingMsg.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMsg(null);
                          setMessageText('');
                        }}
                        aria-label="Cancel edit"
                        className="p-1 text-[#6E6265] hover:text-[#1B1718]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {replyingTo && !editingMsg && (
                    <div className="px-3 py-2 rounded-xl bg-[#FDF5F6] border-l-2 border-[#D85465] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#C24253]">
                          Replying to {replyingTo.senderName}
                        </p>
                        <p className="text-xs text-[#6E6265] truncate">{replyingTo.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyingTo(null)}
                        aria-label="Cancel reply"
                        className="p-1 text-[#6E6265] hover:text-[#1B1718]"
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
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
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
                <div className="p-3 bg-white border-t border-[#EDE1E3] flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-red-600">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
                    <span>Recording voice note...</span>
                    <span className="tabular-nums text-xs text-[#1B1718]">
                      {formatDurationClock(recordingSeconds)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording(true)}
                      className="px-3 py-2 rounded-xl border border-[#EDE1E3] text-xs font-medium text-[#6E6265] hover:text-red-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording(false)}
                      className="px-3.5 py-2 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      Stop &amp; Send
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSend}
                  className="p-2.5 sm:p-3.5 bg-white border-t border-[#EDE1E3] flex items-center gap-1.5 sm:gap-2 shrink-0"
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
                        ? 'bg-[#FCEAEA] text-[#C24253]'
                        : 'text-[#6E6265] hover:text-[#D85465] hover:bg-[#FDF5F6]'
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
                        ? 'bg-[#FCEAEA] text-[#C24253]'
                        : 'text-[#6E6265] hover:text-[#D85465] hover:bg-[#FDF5F6]'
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
                        ? 'bg-[#FCEAEA] text-[#C24253]'
                        : 'text-[#6E6265] hover:text-[#D85465] hover:bg-[#FDF5F6]'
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
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] placeholder:text-[#6E6265]/75 focus:bg-white focus:border-[#D85465] focus:outline-none disabled:opacity-60"
                  />

                  <button
                    type="button"
                    disabled={composerDisabled || Boolean(editingMsg) || uploadProgress !== null}
                    aria-label="Record voice message"
                    title="Record voice note"
                    onClick={() => void startVoiceRecording()}
                    className="p-2 rounded-xl text-[#6E6265] hover:text-[#D85465] hover:bg-[#FDF5F6] shrink-0 disabled:opacity-40 transition-colors"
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
                    className="px-3 sm:px-4 py-2 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0 transition-colors"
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
