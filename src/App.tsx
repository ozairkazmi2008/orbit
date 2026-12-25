import React from 'react';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Bell,
  Compass,
  Gamepad2,
  Gift,
  Home,
  Loader2,
  MessageCircle,
  Orbit,
  Plus,
  Radio,
  Search,
  Settings,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { initAnalytics, setAnalyticsUserId, trackPageView } from './lib/analytics';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  initGuestSessionState,
  pauseGuestSession,
  startOrResumeGuestSession,
  touchGuestSession,
} from './lib/guestSession';
import { clearAuthorizedChatMediaCache } from './lib/media';
import {
  deduplicateUsers,
  ensureUserProfileForAuthUser,
  fetchRegisteredUsers,
  fetchUserConversations,
  followUser,
  getUserPublic,
  updateUserPresence,
} from './lib/orbitApi';
import { attributeReferralAfterAuth, captureReferralCodeFromUrl } from './lib/referralApi';
import { formatReadableError } from './lib/validation';
import type {
  Community,
  Conversation,
  NotificationItem,
  OrbitView,
  Post,
  UserPrivateInfo,
  UserPublic,
} from './types/orbit';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreView } from './components/ExploreView';
import { GamingHubView } from './components/gaming/GamingHubView';
import { GravityCirclesView } from './components/GravityCirclesView';
import { LiveRoomsView } from './components/LiveRoomsView';
import { MessagesView } from './components/MessagesView';
import { CreatePostModal, ReportModal } from './components/Modals';
import { NotificationsView } from './components/NotificationsView';
import {
  EmptyState,
  OrbitAvatar,
  OrbitItCameraLogo,
  OrbitLogoMark,
  OrbitWordmark,
} from './components/OrbitBrand';
import { OrbitItView } from './components/OrbitItView';
import { PostCard } from './components/PostCard';
import { PostComposer } from './components/PostComposer';
import { ProfileSetupWizard } from './components/ProfileSetupWizard';
import { ProfileView } from './components/ProfileView';
import { InviteEarnView } from './components/InviteEarnView';
import { SettingsView } from './components/SettingsView';

function OrbitShell() {
  const [authReady, setAuthReady] = React.useState(false);
  const [authUser, setAuthUser] = React.useState<FirebaseUser | null>(null);
  const [realCurrentUser, setRealCurrentUser] = React.useState<UserPublic | null>(null);

  const [initialGuestState] = React.useState(() => initGuestSessionState());
  const [isGuestMode, setIsGuestMode] = React.useState<boolean>(initialGuestState.active);
  const [guestId, setGuestId] = React.useState<string>(initialGuestState.guestId);
  const [guestNotice, setGuestNotice] = React.useState<string>(
    initialGuestState.status === 'expired' ? initialGuestState.notice : ''
  );
  const [legacyGuestBanner, setLegacyGuestBanner] = React.useState<string>(
    initialGuestState.status === 'legacy_migrated' ? initialGuestState.notice : ''
  );
  const [authPromptReason, setAuthPromptReason] = React.useState<string | null>(null);
  const [publicFeedError, setPublicFeedError] = React.useState('');
  const [publicRefreshNonce, setPublicRefreshNonce] = React.useState(0);

  const isAccountVerified = React.useCallback((user: FirebaseUser | null): boolean => {
    if (!user || user.isAnonymous) return false;
    return user.emailVerified || user.providerData.some((p) => p.providerId === 'google.com');
  }, []);

  const isGuestActive = !isAccountVerified(authUser) && isGuestMode;

  const guestUser: UserPublic = React.useMemo(
    () => ({
      uid: guestId || 'guest_explorer',
      username: 'guest_explorer',
      displayName: 'Guest Explorer',
      bio: 'Browsing public posts and profiles on ORBIT as a guest.',
      location: '',
      website: '',
      avatarUrl: '',
      coverUrl: '',
      interests: ['Explore', 'Community'],
      isPrivate: false,
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      profileCompleted: true,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    }),
    [guestId]
  );

  const currentUser = realCurrentUser || (isGuestActive ? guestUser : null);
  const effectiveAuthUser =
    authUser ||
    ({
      uid: currentUser?.uid || 'guest_explorer',
      email: '',
      emailVerified: false,
      isAnonymous: true,
    } as unknown as FirebaseUser);
  const [privateInfo, setPrivateInfo] = React.useState<UserPrivateInfo | null>(null);
  const [loadingProfile, setLoadingProfile] = React.useState(false);
  const [editingProfile, setEditingProfile] = React.useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = React.useState(false);

  const [view, setView] = React.useState<OrbitView>('messages');
  const [selectedProfileUid, setSelectedProfileUid] = React.useState<string | null>(null);
  const [selectedCommunityId, setSelectedCommunityId] = React.useState<string | null>(null);
  const [selectedConversationId, setSelectedConversationId] = React.useState<string | null>(null);
  const [exploreQuery, setExploreQuery] = React.useState('');
  const [headerSearch, setHeaderSearch] = React.useState('');
  const [feedFilter, setFeedFilter] = React.useState<'all' | 'following'>('all');
  const [createPostOpen, setCreatePostOpen] = React.useState(false);
  const handledDeepLinkRef = React.useRef(false);
  const [reportTarget, setReportTarget] = React.useState<{
    type: 'post' | 'user' | 'community' | 'message';
    id: string;
    label: string;
  } | null>(null);

  // Live Firestore collections (strictly real records, zero fake data)
  const [allUsers, setAllUsers] = React.useState<UserPublic[]>([]);
  const [usersLoading, setUsersLoading] = React.useState(true);
  const [usersError, setUsersError] = React.useState('');
  const [publicPosts, setPublicPosts] = React.useState<Post[]>([]);
  const [ownPosts, setOwnPosts] = React.useState<Post[]>([]);
  const [communities, setCommunities] = React.useState<Community[]>([]);
  const [joinedCommunityIds, setJoinedCommunityIds] = React.useState<Set<string>>(new Set());
  const [followingIds, setFollowingIds] = React.useState<Set<string>>(new Set());
  const [bookmarkedPostIds, setBookmarkedPostIds] = React.useState<Set<string>>(new Set());
  const [blockedUserIds, setBlockedUserIds] = React.useState<Set<string>>(new Set());
  const [mutedUserIds, setMutedUserIds] = React.useState<Set<string>>(new Set());
  const [conversations, setConversations] = React.useState<Conversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = React.useState(false);
  const [conversationsError, setConversationsError] = React.useState('');
  const [pendingConversation, setPendingConversation] = React.useState<Conversation | null>(null);
  const [notifications, setNotifications] = React.useState<NotificationItem[]>([]);
  const [presenceMap, setPresenceMap] = React.useState<Record<string, boolean>>({});

  const [viewedExternalUser, setViewedExternalUser] = React.useState<UserPublic | null>(null);

  const loadAuthenticatedProfile = React.useCallback(async (user: FirebaseUser) => {
    setLoadingProfile(true);
    try {
      const { profile, privateInfo: priv } = await ensureUserProfileForAuthUser(user);
      setRealCurrentUser(profile);
      setPrivateInfo(priv);
      setOnboardingDismissed(
        profile.profileCompleted ||
          localStorage.getItem(`orbit_onboarding_seen_${user.uid}`) === '1'
      );
      // Idempotently attribute first-touch referral code once verified (never overwrites existing attribution)
      void attributeReferralAfterAuth(profile);
    } catch (err) {
      console.error('Failed to ensure authenticated user profile:', err);
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  // Initialize Google Analytics 4 and capture incoming referral code immediately on mount
  React.useEffect(() => {
    void initAnalytics();
    captureReferralCodeFromUrl();
  }, []);

  // Auth Readiness Gate
  React.useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (isAccountVerified(user)) {
        pauseGuestSession();
        setIsGuestMode(false);
        setGuestNotice('');
        setLegacyGuestBanner('');
        setAuthPromptReason(null);
        void loadAuthenticatedProfile(user!);
      } else {
        clearAuthorizedChatMediaCache();
        setRealCurrentUser(null);
        setPrivateInfo(null);
        setSelectedConversationId(null);
        setPendingConversation(null);
        setConversations([]);
        setConversationsLoading(false);
        setConversationsError('');
        setNotifications([]);
        setOwnPosts([]);
        setFollowingIds(new Set());
        setBookmarkedPostIds(new Set());
        setBlockedUserIds(new Set());
        setMutedUserIds(new Set());
        setJoinedCommunityIds(new Set());
        setOnboardingDismissed(false);
        setEditingProfile(false);
      }
    });
    return unsub;
  }, [isAccountVerified, loadAuthenticatedProfile]);

  React.useEffect(() => {
    if (!authReady) return;
    setAnalyticsUserId(isAccountVerified(authUser) ? authUser!.uid : null);
  }, [authReady, authUser, isAccountVerified]);

  React.useEffect(() => {
    if (isGuestActive) {
      touchGuestSession();
    }
  }, [isGuestActive, view]);

  const handleVerifiedRefresh = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    if (isAccountVerified(refreshed)) {
      await refreshed.getIdToken(true);
      setAuthUser(refreshed);
      await loadAuthenticatedProfile(refreshed);
      return true;
    }
    return false;
  };

  // 1) Shared Public Firestore subscriptions (unified across verified accounts AND guests)
  React.useEffect(() => {
    if (!authReady) return;

    const unsubs: Array<() => void> = [];

    // Registered users directory (public profile fields only, zero PII)
    setUsersLoading(true);
    setUsersError('');
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users'), limit(150)),
        (snap) => {
          setAllUsers(deduplicateUsers(snap.docs.map((d) => d.data() as UserPublic)));
          setUsersError('');
          setUsersLoading(false);
        },
        (err) => {
          setUsersError(formatReadableError(err, 'Unable to load registered users.'));
          setUsersLoading(false);
        }
      )
    );

    // Public posts (central database; sorted client-side)
    setPublicFeedError('');
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('visibility', '==', 'public'), limit(60)),
        (snap) => {
          setPublicPosts(snap.docs.map((d) => d.data() as Post));
          setPublicFeedError('');
        },
        (err) => {
          setPublicFeedError(formatReadableError(err, 'Unable to load public posts right now.'));
        }
      )
    );

    // Gravity Circles directory
    unsubs.push(
      onSnapshot(
        query(collection(db, 'communities'), limit(50)),
        (snap) => {
          setCommunities(snap.docs.map((d) => d.data() as Community));
        },
        () => {}
      )
    );

    return () => {
      for (const u of unsubs) u();
    };
  }, [authReady, publicRefreshNonce]);

  // 2) Account-scoped private & personal Firestore subscriptions (ONLY for verified registered accounts)
  const uid = isAccountVerified(authUser) && realCurrentUser ? realCurrentUser.uid : null;

  React.useEffect(() => {
    if (!authReady || !uid) return;

    const unsubs: Array<() => void> = [];

    // 1. Current user's own profile doc
    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) setRealCurrentUser(snap.data() as UserPublic);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
      )
    );

    // 2. Own posts (includes followers-only / community posts authored by current user)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('authorId', '==', uid), limit(50)),
        (snap) => {
          setOwnPosts(snap.docs.map((d) => d.data() as Post));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
      )
    );

    // 7. Follows (outgoing)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'follows'), where('followerId', '==', uid), limit(100)),
        (snap) => {
          setFollowingIds(new Set(snap.docs.map((d) => d.data().followingId as string)));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'follows')
      )
    );

    // 8. Bookmarks
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'bookmarks'), limit(100)),
        (snap) => {
          setBookmarkedPostIds(new Set(snap.docs.map((d) => d.data().postId as string)));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/bookmarks`)
      )
    );

    // 9. Blocks & Mutes
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'blocks'), limit(100)),
        (snap) => {
          setBlockedUserIds(new Set(snap.docs.map((d) => d.data().targetId as string)));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/blocks`)
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'mutes'), limit(100)),
        (snap) => {
          setMutedUserIds(new Set(snap.docs.map((d) => d.data().targetId as string)));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/mutes`)
      )
    );

    // 10. Conversations
    setConversationsLoading(true);
    setConversationsError('');
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'conversations'),
          where('participantIds', 'array-contains', uid),
          limit(50)
        ),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as Conversation);
          list.sort((a, b) => {
            const ta = a.lastMessageAt?.toMillis() ?? a.updatedAt?.toMillis() ?? Date.now();
            const tb = b.lastMessageAt?.toMillis() ?? b.updatedAt?.toMillis() ?? Date.now();
            return tb - ta;
          });
          setConversations(list);
          setConversationsError('');
          setConversationsLoading(false);
          setPendingConversation((prev) =>
            prev && list.some((c) => c.id === prev.id) ? null : prev
          );
        },
        (err) => {
          setConversationsError(formatReadableError(err, 'Unable to load conversations.'));
          setConversationsLoading(false);
        }
      )
    );

    // 11. Notifications
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(60)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as NotificationItem);
          list.sort((a, b) => {
            const ta = a.createdAt ? a.createdAt.toMillis() : 0;
            const tb = b.createdAt ? b.createdAt.toMillis() : 0;
            return tb - ta;
          });
          setNotifications(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    return () => {
      for (const u of unsubs) u();
    };
  }, [authReady, uid]);

  // Real-time online/offline presence heartbeat
  React.useEffect(() => {
    if (!authReady || !uid) return;
    void updateUserPresence(uid, document.visibilityState !== 'hidden');

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void updateUserPresence(uid, true);
      }
    }, 60_000);

    const handleVisibility = () => {
      void updateUserPresence(uid, document.visibilityState !== 'hidden');
    };
    const handlePageHide = () => {
      void updateUserPresence(uid, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      void updateUserPresence(uid, false);
    };
  }, [authReady, uid]);

  // Track which Gravity Circles the current user is an active member of
  React.useEffect(() => {
    if (!uid || communities.length === 0) {
      setJoinedCommunityIds(new Set());
      return;
    }
    const activeMap = new Set<string>();
    const unsubs = communities.slice(0, 30).map((c) =>
      onSnapshot(
        doc(db, 'communities', c.id, 'members', uid),
        (snap) => {
          if (snap.exists() && snap.data().status === 'active') {
            activeMap.add(c.id);
          } else {
            activeMap.delete(c.id);
          }
          setJoinedCommunityIds(new Set(activeMap));
        },
        () => {}
      )
    );
    return () => {
      for (const u of unsubs) u();
    };
  }, [uid, communities]);

  // Fetch genuine presence docs for directory members (only when signed in, never fabricated)
  React.useEffect(() => {
    if (!authReady || !uid || allUsers.length === 0) {
      setPresenceMap({});
      return;
    }

    let cancelled = false;
    const targetUids = allUsers
      .map((u) => u.uid)
      .filter((id) => id && id !== uid)
      .slice(0, 30);

    const loadPresence = async () => {
      const next: Record<string, boolean> = {};
      const now = Date.now();
      await Promise.all(
        targetUids.map(async (targetUid) => {
          try {
            const snap = await getDoc(doc(db, 'presence', targetUid));
            if (snap.exists()) {
              const data = snap.data() as { online?: boolean; lastSeenAt?: Timestamp };
              const fresh =
                !data.lastSeenAt || now - data.lastSeenAt.toMillis() < 180_000;
              next[targetUid] = Boolean(data.online && fresh);
            }
          } catch {
            // Presence doc not readable or unavailable
          }
        })
      );
      if (!cancelled) {
        setPresenceMap(next);
      }
    };

    void loadPresence();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void loadPresence();
      }
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authReady, uid, allUsers]);

  // Merge and sort posts chronologically
  const allPosts = React.useMemo(() => {
    const map = new Map<string, Post>();
    for (const p of publicPosts) map.set(p.id, p);
    for (const p of ownPosts) map.set(p.id, p);
    return Array.from(map.values())
      .filter((p) => !blockedUserIds.has(p.authorId) && !mutedUserIds.has(p.authorId))
      .sort((a, b) => {
        const ta = a.createdAt ? a.createdAt.toMillis() : Date.now();
        const tb = b.createdAt ? b.createdAt.toMillis() : Date.now();
        return tb - ta;
      });
  }, [publicPosts, ownPosts, blockedUserIds, mutedUserIds]);

  const homeFeedPosts = React.useMemo(() => {
    if (!currentUser) return [];
    if (!isGuestActive && feedFilter === 'following') {
      return allPosts.filter(
        (p) => p.authorId === currentUser.uid || followingIds.has(p.authorId)
      );
    }
    return allPosts;
  }, [allPosts, feedFilter, currentUser, followingIds, isGuestActive]);

  // Right sidebar computed strictly from real records
  const suggestedUsers = React.useMemo(() => {
    if (!currentUser) return [];
    return allUsers
      .filter(
        (u) =>
          u.uid !== currentUser.uid &&
          !followingIds.has(u.uid) &&
          !blockedUserIds.has(u.uid)
      )
      .slice(0, 4);
  }, [allUsers, currentUser, followingIds, blockedUserIds]);

  const trendingTopics = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allPosts) {
      for (const h of p.hashtags) counts.set(h, (counts.get(h) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [allPosts]);

  const unreadMessagesCount = React.useMemo(() => {
    if (!currentUser) return 0;
    return conversations.reduce((sum, conv) => {
      if (conv.type !== 'group') {
        const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || '';
        if (blockedUserIds.has(peerId)) return sum;
      }
      return sum + (conv.unreadCounts?.[currentUser.uid] || 0);
    }, 0);
  }, [conversations, currentUser, blockedUserIds]);

  const unreadNotificationsCount = React.useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // Navigation helpers
  const openProfile = (targetUid: string) => {
    setSelectedProfileUid(targetUid);
    setView('profile');
  };

  const openCommunity = (communityId: string) => {
    setSelectedCommunityId(communityId);
    setView('circles');
  };

  const openConversation = (conversationOrId: string | Conversation) => {
    if (typeof conversationOrId === 'string') {
      setSelectedConversationId(conversationOrId);
    } else {
      setPendingConversation(conversationOrId);
      setSelectedConversationId(conversationOrId.id);
    }
    setView('messages');
  };

  const openExploreWithQuery = (q: string) => {
    setExploreQuery(q);
    setView('explore');
  };

  const refreshUsers = React.useCallback(async () => {
    setUsersLoading(true);
    setUsersError('');
    try {
      const list = await fetchRegisteredUsers(150);
      setAllUsers(list);
    } catch (err) {
      setUsersError(formatReadableError(err, 'Unable to refresh registered users.'));
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const refreshConversations = React.useCallback(async () => {
    if (!uid) return;
    setConversationsLoading(true);
    setConversationsError('');
    try {
      const list = await fetchUserConversations(uid, 50);
      setConversations(list);
    } catch (err) {
      setConversationsError(formatReadableError(err, 'Unable to refresh conversations.'));
    } finally {
      setConversationsLoading(false);
    }
  }, [uid]);

  React.useEffect(() => {
    if (!selectedProfileUid || (currentUser && selectedProfileUid === currentUser.uid)) {
      setViewedExternalUser(null);
      return;
    }
    const cached = allUsers.find((u) => u.uid === selectedProfileUid);
    if (cached) {
      setViewedExternalUser(cached);
      return;
    }
    let active = true;
    void getUserPublic(selectedProfileUid)
      .then((fetched) => {
        if (!active) return;
        setViewedExternalUser(fetched);
      })
      .catch(() => {
        if (!active) return;
        setViewedExternalUser(null);
      });
    return () => {
      active = false;
    };
  }, [selectedProfileUid, currentUser, allUsers]);

  React.useEffect(() => {
    if (handledDeepLinkRef.current || !currentUser) return;
    const params = new URLSearchParams(window.location.search);
    const targetUsername = params.get('u')?.trim().toLowerCase();
    const targetPostId = params.get('post')?.trim();
    const targetMafia = params.get('mafia')?.trim() || params.get('room')?.trim();
    const targetLive = (params.get('live') || '').replace(/[^a-zA-Z0-9]/g, '');

    if (targetLive.length >= 4) {
      handledDeepLinkRef.current = true;
      setView('live');
      return;
    }

    if (targetMafia) {
      handledDeepLinkRef.current = true;
      setView('gaming');
      return;
    }

    if (!targetUsername && !targetPostId) {
      handledDeepLinkRef.current = true;
      return;
    }

    if (targetUsername && allUsers.length > 0) {
      const matched = allUsers.find((u) => u.username.toLowerCase() === targetUsername);
      if (matched) {
        handledDeepLinkRef.current = true;
        setSelectedProfileUid(matched.uid);
        setView('profile');
      }
      return;
    }

    if (targetPostId && allPosts.length > 0) {
      const matchedPost = allPosts.find((p) => p.id === targetPostId);
      if (matchedPost) {
        handledDeepLinkRef.current = true;
        setFeedFilter('all');
        setView('home');
      }
    }
  }, [currentUser, allUsers, allPosts]);

  const needsOnboarding = Boolean(currentUser && !currentUser.profileCompleted && !onboardingDismissed);

  React.useEffect(() => {
    if (!authReady || !authUser || !isAccountVerified(authUser)) return;
    if (loadingProfile && !currentUser) return;

    if (currentUser && editingProfile) {
      trackPageView('/profile/edit', 'ORBIT — Edit profile');
      return;
    }
    if (!currentUser || needsOnboarding) {
      trackPageView('/onboarding', 'ORBIT — Complete profile');
      return;
    }

    const routeMap: Record<OrbitView, { path: string; title: string }> = {
      home: { path: '/home', title: 'ORBIT — Home' },
      explore: { path: '/discover', title: 'ORBIT — Discover' },
      'orbit-it': { path: '/orbit-it', title: 'ORBIT — ORBIT IT' },
      circles: {
        path: selectedCommunityId ? `/circles/${selectedCommunityId}` : '/circles',
        title: 'ORBIT — Communities',
      },
      live: { path: '/live', title: 'ORBIT — Live Rooms' },
      messages: {
        path: selectedConversationId ? '/messages/thread' : '/messages',
        title: 'ORBIT — Messages',
      },
      gaming: { path: '/gaming', title: 'ORBIT — Gaming' },
      notifications: { path: '/notifications', title: 'ORBIT — Notifications' },
      profile: {
        path:
          selectedProfileUid && selectedProfileUid !== currentUser.uid
            ? '/profile/member'
            : '/profile',
        title: 'ORBIT — Profile',
      },
      settings: { path: '/settings', title: 'ORBIT — Settings' },
      invite: { path: '/invite', title: 'ORBIT — Invite & Earn' },
    };

    const target = routeMap[view] || routeMap.home;
    trackPageView(target.path, target.title);
  }, [
    authReady,
    authUser,
    isAccountVerified,
    loadingProfile,
    currentUser,
    editingProfile,
    needsOnboarding,
    view,
    selectedCommunityId,
    selectedConversationId,
    selectedProfileUid,
  ]);

  const handleContinueAsGuest = () => {
    const session = startOrResumeGuestSession();
    setGuestId(session.guestId);
    setGuestNotice('');
    setIsGuestMode(true);
    setAuthPromptReason(null);
  };

  const handleGoToSignIn = () => {
    pauseGuestSession();
    setIsGuestMode(false);
    setAuthPromptReason(null);
    if (auth.currentUser && !isAccountVerified(auth.currentUser)) {
      void signOut(auth);
    }
  };

  // Loading gate
  if (!authReady || (isAccountVerified(authUser) && loadingProfile && !realCurrentUser)) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex flex-col items-center justify-center gap-3">
        <OrbitLogoMark size={40} />
        <Loader2 className="w-5 h-5 text-[var(--accent-primary)] animate-spin" />
      </div>
    );
  }

  // Unauthenticated or unverified email gate (unless guest mode)
  if (!isAccountVerified(authUser) && !isGuestMode) {
    return (
      <AuthScreen
        unverifiedUser={authUser && !isAccountVerified(authUser) ? authUser : null}
        onVerifiedRefresh={handleVerifiedRefresh}
        onContinueAsGuest={handleContinueAsGuest}
        guestNotice={guestNotice}
      />
    );
  }

  // Profile Setup Wizard (first-time onboarding or explicit Edit Profile for verified accounts only)
  if (!currentUser || (!isGuestActive && (editingProfile || needsOnboarding))) {
    return (
      <ProfileSetupWizard
        authUser={effectiveAuthUser}
        existingProfile={realCurrentUser}
        existingPrivate={privateInfo}
        isEditingExisting={Boolean(realCurrentUser && editingProfile)}
        onComplete={async () => {
          localStorage.setItem(`orbit_onboarding_seen_${effectiveAuthUser.uid}`, '1');
          setOnboardingDismissed(true);
          setEditingProfile(false);
          if (authUser) {
            await loadAuthenticatedProfile(authUser);
          }
        }}
        onCancel={realCurrentUser && editingProfile ? () => setEditingProfile(false) : undefined}
      />
    );
  }

  const viewedProfileUser =
    allUsers.find((u) => u.uid === (selectedProfileUid || currentUser.uid)) ||
    (viewedExternalUser && viewedExternalUser.uid === selectedProfileUid ? viewedExternalUser : null) ||
    currentUser;

  const primaryNavItems: Array<{
    id: OrbitView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'messages', label: 'Messages', icon: MessageCircle, badge: unreadMessagesCount },
    { id: 'explore', label: 'Discover', icon: Compass },
    { id: 'circles', label: 'Communities', icon: Users },
    { id: 'live', label: 'Live', icon: Radio },
    { id: 'gaming', label: 'Gaming', icon: Gamepad2 },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const secondaryNavItems: Array<{
    id: OrbitView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'home', label: 'Public Feed', icon: Home },
    { id: 'orbit-it', label: 'ORBIT IT', icon: Orbit },
    { id: 'invite', label: 'Invite & Earn', icon: Gift },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotificationsCount },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const mobileNavItems: Array<{
    id: OrbitView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'messages', label: 'Messages', icon: MessageCircle, badge: unreadMessagesCount },
    { id: 'explore', label: 'Discover', icon: Compass },
    { id: 'circles', label: 'Communities', icon: Users },
    { id: 'live', label: 'Live', icon: Radio },
    { id: 'gaming', label: 'Gaming', icon: Gamepad2 },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 h-13 bg-[var(--bg-primary)]/95 backdrop-blur-md border-b border-[var(--border-color)] px-3.5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setView('messages')}
          className="inline-flex items-center gap-2 min-h-[44px]"
        >
          <OrbitWordmark size="sm" showSwoosh={false} />
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Open ORBIT IT"
            onClick={() => setView('orbit-it')}
            className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center transition-colors ${
              view === 'orbit-it'
                ? 'bg-[var(--accent-tint)] border-[var(--accent-primary)]'
                : 'border-[var(--border-color)] bg-[var(--input-background)] hover:bg-[var(--hover-background)]'
            }`}
          >
            <OrbitItCameraLogo size={22} animated={false} />
          </button>
          <button
            type="button"
            aria-label="Share a thought"
            onClick={() => {
              if (isGuestActive) {
                setAuthPromptReason('publish posts');
              } else {
                setCreatePostOpen(true);
              }
            }}
            className="min-h-[38px] min-w-[38px] rounded-xl orbit-gradient-btn text-white flex items-center justify-center transition-all"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => setView('notifications')}
            className={`relative min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center transition-colors ${
              view === 'notifications'
                ? 'bg-[var(--accent-tint)] border-[var(--accent-primary)] text-[var(--accent-soft)]'
                : 'border-[var(--border-color)] bg-[var(--input-background)] hover:bg-[var(--hover-background)] text-[var(--text-primary)]'
            }`}
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full bg-[var(--accent-primary)] text-[var(--button-primary-text)] text-[10px] font-bold tabular-nums">
                {unreadNotificationsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label="Invite & Earn"
            onClick={() => setView('invite')}
            className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center transition-colors ${
              view === 'invite'
                ? 'bg-[var(--accent-tint)] border-[var(--accent-primary)] text-[var(--accent-soft)]'
                : 'border-[var(--border-color)] bg-[var(--input-background)] hover:bg-[var(--hover-background)] text-[var(--text-primary)]'
            }`}
          >
            <Gift className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Settings"
            onClick={() => setView('settings')}
            className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center transition-colors ${
              view === 'settings'
                ? 'bg-[var(--accent-tint)] border-[var(--accent-primary)] text-[var(--accent-soft)]'
                : 'border-[var(--border-color)] bg-[var(--input-background)] hover:bg-[var(--hover-background)] text-[var(--text-secondary)]'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Desktop Container */}
      <div className="max-w-[1400px] mx-auto px-2.5 sm:px-6 lg:px-8 py-3 sm:py-5 lg:py-6 pb-20 lg:pb-8 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Left Navigation Sidebar (Desktop) */}
        <aside className="hidden lg:flex lg:col-span-3 xl:col-span-2 flex-col justify-between sticky top-6 bg-[#111118] border border-[var(--border-color)] rounded-3xl p-4 min-h-[calc(100vh-3.25rem)] shadow-[0_14px_40px_-14px_rgba(0,0,0,0.8)]">
          <div>
            <button
              type="button"
              onClick={() => setView('messages')}
              className="flex items-center px-2 py-2 mb-5"
            >
              <OrbitWordmark size="md" showSwoosh />
            </button>

            <nav aria-label="Primary navigation" className="space-y-1">
              {primaryNavItems.map((item) => {
                const Icon = item.icon;
                const active =
                  view === item.id &&
                  (item.id !== 'profile' || selectedProfileUid === currentUser.uid || !selectedProfileUid);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'profile') setSelectedProfileUid(currentUser.uid);
                      if (item.id === 'circles') setSelectedCommunityId(null);
                      setView(item.id);
                    }}
                    className={`w-full px-3 py-2.5 rounded-2xl flex items-center justify-between text-sm font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-[var(--accent-tint)] text-[var(--accent-soft)] border border-[var(--accent-border)]'
                        : 'text-[#D4D2DF] hover:text-[var(--text-primary)] hover:bg-[var(--hover-background)] border border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FF559F]' : 'text-[#8C8A9B]'}`} />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-primary)] text-[var(--button-primary-text)] text-[10px] font-bold tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="my-4 border-t border-[var(--border-color)]" />

            <nav aria-label="More options" className="space-y-1">
              {secondaryNavItems.map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    className={`w-full px-3 py-2 rounded-2xl flex items-center justify-between text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--accent-tint)] text-[var(--accent-soft)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-background)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {item.id === 'orbit-it' ? (
                        <OrbitItCameraLogo size={20} animated />
                      ) : (
                        <Icon className="w-4 h-4 shrink-0" />
                      )}
                      <span className={item.id === 'orbit-it' ? 'font-display font-bold tracking-tight' : ''}>
                        {item.label}
                      </span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-primary)] text-[var(--button-primary-text)] text-[10px] font-bold tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => {
                if (isGuestActive) {
                  setAuthPromptReason('publish posts');
                } else {
                  setCreatePostOpen(true);
                }
              }}
              className="mt-3 w-full py-2.5 px-4 rounded-2xl orbit-gradient-btn text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Share Thought
            </button>
          </div>

          <button
            type="button"
            onClick={() => openProfile(currentUser.uid)}
            className="mt-6 pt-4 border-t border-[var(--border-color)] flex items-center gap-2.5 text-left hover:opacity-85 transition-opacity"
          >
            <OrbitAvatar src={currentUser.avatarUrl} name={currentUser.displayName} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {currentUser.displayName}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">@{currentUser.username}</p>
            </div>
          </button>
        </aside>

        {/* Central Main Column */}
        <main
          className={
            view === 'messages' ||
            view === 'orbit-it' ||
            view === 'gaming' ||
            view === 'live' ||
            view === 'settings' ||
            view === 'invite'
              ? 'lg:col-span-9 xl:col-span-10 min-w-0'
              : 'lg:col-span-6 xl:col-span-7 min-w-0 space-y-5'
          }
        >
          {legacyGuestBanner && (
            <div className="p-3 rounded-2xl bg-[var(--input-background)] border border-[var(--border-color)] flex items-start justify-between gap-3 text-xs text-[var(--text-body)]">
              <span>{legacyGuestBanner}</span>
              <button
                type="button"
                onClick={() => setLegacyGuestBanner('')}
                aria-label="Dismiss notice"
                className="p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {view === 'home' && (
            <>
              <PostComposer
                currentUser={currentUser}
                isGuest={isGuestActive}
                onRequireAuth={setAuthPromptReason}
              />

              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-1 p-1 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setFeedFilter('all')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      feedFilter === 'all'
                        ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    All updates
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isGuestActive) {
                        setAuthPromptReason('view a personalized Following feed');
                        return;
                      }
                      setFeedFilter('following');
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      feedFilter === 'following'
                        ? 'bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Following
                  </button>
                </div>
              </div>

              {publicFeedError && homeFeedPosts.length === 0 ? (
                <EmptyState
                  title="Could not load public feed"
                  description={publicFeedError}
                  illustration="feed"
                  action={
                    <button
                      type="button"
                      onClick={() => setPublicRefreshNonce((n) => n + 1)}
                      className="px-4 py-2.5 rounded-xl orbit-gradient-btn text-white text-sm font-medium transition-colors"
                    >
                      Retry
                    </button>
                  }
                />
              ) : homeFeedPosts.length === 0 ? (
                <EmptyState
                  title="Start the conversation."
                  description="Share your thoughts, feelings, and questions above, or explore public discussions and Communities."
                  illustration="feed"
                  action={
                    <button
                      type="button"
                      onClick={() => setView('explore')}
                      className="px-4 py-2.5 rounded-xl orbit-gradient-btn text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
                    >
                      <Compass className="w-4 h-4" />
                      Discover people &amp; communities
                    </button>
                  }
                />
              ) : (
                <div className="space-y-4">
                  {homeFeedPosts.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      currentUser={currentUser}
                      isBookmarked={bookmarkedPostIds.has(post.id)}
                      isGuest={isGuestActive}
                      onRequireAuth={setAuthPromptReason}
                      onOpenProfile={openProfile}
                      onOpenCommunity={openCommunity}
                      onSearchTag={openExploreWithQuery}
                      onReportPost={(p) => {
                        if (isGuestActive) {
                          setAuthPromptReason('report content');
                          return;
                        }
                        setReportTarget({
                          type: 'post',
                          id: p.id,
                          label: `Post by @${p.authorUsername}`,
                        });
                      }}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {view === 'explore' && (
            <ExploreView
              currentUser={currentUser}
              allUsers={allUsers}
              usersLoading={usersLoading}
              usersError={usersError}
              posts={allPosts}
              communities={communities}
              followingIds={followingIds}
              bookmarkedPostIds={bookmarkedPostIds}
              blockedUserIds={blockedUserIds}
              presenceMap={presenceMap}
              initialQuery={exploreQuery}
              isGuest={isGuestActive}
              onRequireAuth={setAuthPromptReason}
              onRefreshUsers={refreshUsers}
              onOpenProfile={openProfile}
              onOpenCommunity={openCommunity}
              onOpenConversation={openConversation}
              onReportPost={(p) => {
                if (isGuestActive) {
                  setAuthPromptReason('report content');
                  return;
                }
                setReportTarget({
                  type: 'post',
                  id: p.id,
                  label: `Post by @${p.authorUsername}`,
                });
              }}
            />
          )}

          {view === 'live' && (
            <LiveRoomsView
              currentUser={currentUser}
              isGuest={isGuestActive}
              onRequireAuth={setAuthPromptReason}
              onOpenProfile={openProfile}
            />
          )}

          {view === 'orbit-it' &&
            (isGuestActive ? (
              <EmptyState
                title="ORBIT IT requires an account"
                description="Sign in or create an ORBIT account to capture and send private snaps to your friends."
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleGoToSignIn}
                      className="px-4 py-2.5 rounded-xl orbit-gradient-btn text-white text-sm font-medium transition-colors"
                    >
                      Sign in / Create Account
                    </button>
                    <button
                      type="button"
                      onClick={() => setView('messages')}
                      className="px-4 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)] hover:bg-[var(--hover-background)] text-sm font-medium text-[var(--text-primary)]"
                    >
                      Back to Messages
                    </button>
                  </div>
                }
              />
            ) : (
              <OrbitItView
                currentUser={currentUser}
                allUsers={allUsers}
                followingIds={followingIds}
                blockedUserIds={blockedUserIds}
                conversations={conversations}
                onOpenConversation={(conv) => {
                  setPendingConversation(conv);
                  setSelectedConversationId(conv.id);
                  setView('messages');
                }}
                onBackHome={() => setView('messages')}
              />
            ))}

          {view === 'circles' && (
            <GravityCirclesView
              currentUser={currentUser}
              communities={communities}
              joinedCommunityIds={joinedCommunityIds}
              selectedCommunityId={selectedCommunityId}
              onSelectCommunity={setSelectedCommunityId}
              bookmarkedPostIds={bookmarkedPostIds}
              isGuest={isGuestActive}
              onRequireAuth={setAuthPromptReason}
              onOpenProfile={openProfile}
              onSearchTag={openExploreWithQuery}
              onReportPost={(p) => {
                if (isGuestActive) {
                  setAuthPromptReason('report content');
                  return;
                }
                setReportTarget({
                  type: 'post',
                  id: p.id,
                  label: `Post by @${p.authorUsername}`,
                });
              }}
            />
          )}

          {view === 'messages' && (
            <MessagesView
              currentUser={currentUser}
              allUsers={allUsers}
              conversations={conversations}
              pendingConversation={pendingConversation}
              conversationsLoading={conversationsLoading}
              conversationsError={conversationsError}
              selectedConversationId={selectedConversationId}
              onSelectConversation={setSelectedConversationId}
              onConversationOpened={(conv) => setPendingConversation(conv)}
              onRefreshConversations={refreshConversations}
              followingIds={followingIds}
              blockedUserIds={blockedUserIds}
              isGuest={isGuestActive}
              onRequireAuth={setAuthPromptReason}
              onOpenProfile={openProfile}
              onOpenExplore={() => setView('explore')}
              onOpenCommunities={() => {
                setSelectedCommunityId(null);
                setView('circles');
              }}
              onReportUser={(targetUid, label) => {
                if (isGuestActive) {
                  setAuthPromptReason('report a user');
                  return;
                }
                setReportTarget({ type: 'user', id: targetUid, label });
              }}
            />
          )}

          {view === 'gaming' &&
            (isGuestActive ? (
              <EmptyState
                title="MAFIAnight requires an account"
                description="Sign in or create an ORBIT account to create or join live multiplayer MAFIAnight matches."
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleGoToSignIn}
                      className="px-4 py-2.5 rounded-xl orbit-gradient-btn text-white text-sm font-medium transition-colors"
                    >
                      Sign in / Create Account
                    </button>
                    <button
                      type="button"
                      onClick={() => setView('messages')}
                      className="px-4 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)] hover:bg-[var(--hover-background)] text-sm font-medium text-[var(--text-primary)]"
                    >
                      Back to Messages
                    </button>
                  </div>
                }
              />
            ) : (
              <GamingHubView
                currentUser={currentUser}
                allUsers={allUsers}
                followingIds={followingIds}
                blockedUserIds={blockedUserIds}
              />
            ))}

          {view === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              isGuest={isGuestActive}
              onRequireAuth={setAuthPromptReason}
              onOpenProfile={openProfile}
              onOpenCommunity={openCommunity}
              onOpenConversation={openConversation}
              onOpenInvite={() => setView('invite')}
            />
          )}

          {view === 'invite' && (
            <InviteEarnView
              profile={isGuestActive ? null : realCurrentUser}
              isGuest={isGuestActive}
              onRequireAuth={setAuthPromptReason}
              onOpenProfile={openProfile}
              onOpenThemeStudio={() => setView('settings')}
            />
          )}

          {view === 'profile' && (
            <ProfileView
              profileUser={viewedProfileUser}
              currentUser={currentUser}
              currentUserPrivate={privateInfo}
              posts={allPosts}
              communities={communities}
              joinedCommunityIds={joinedCommunityIds}
              followingIds={followingIds}
              bookmarkedPostIds={bookmarkedPostIds}
              blockedUserIds={blockedUserIds}
              mutedUserIds={mutedUserIds}
              isGuest={isGuestActive}
              onRequireAuth={setAuthPromptReason}
              onEditProfile={() => setEditingProfile(true)}
              onOpenSettings={() => setView('settings')}
              onOpenInvite={() => setView('invite')}
              onOpenProfile={openProfile}
              onOpenCommunity={openCommunity}
              onOpenConversation={openConversation}
              onExploreTopic={openExploreWithQuery}
              onReportPost={(p) => {
                if (isGuestActive) {
                  setAuthPromptReason('report content');
                  return;
                }
                setReportTarget({
                  type: 'post',
                  id: p.id,
                  label: `Post by @${p.authorUsername}`,
                });
              }}
              onReportUser={(targetUid, label) => {
                if (isGuestActive) {
                  setAuthPromptReason('report a user');
                  return;
                }
                setReportTarget({ type: 'user', id: targetUid, label });
              }}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              authUser={effectiveAuthUser}
              currentUser={currentUser}
              privateInfo={privateInfo}
              allUsers={allUsers}
              blockedUserIds={blockedUserIds}
              mutedUserIds={mutedUserIds}
              isGuest={isGuestActive}
              onExitGuest={handleGoToSignIn}
            />
          )}
        </main>

        {/* Right Discovery Sidebar (Desktop) */}
        {view !== 'messages' &&
          view !== 'orbit-it' &&
          view !== 'gaming' &&
          view !== 'live' &&
          view !== 'settings' &&
          view !== 'invite' && (
          <aside className="hidden lg:block lg:col-span-3 space-y-5 sticky top-6">
            {/* Global Search Box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                openExploreWithQuery(headerSearch);
              }}
              className="relative"
            >
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder="Search ORBIT..."
                className="w-full pl-9 pr-4 py-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--input-background)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </form>

            {/* Suggested Connections (Real registered users only) */}
            <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3.5">
                <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">People on ORBIT</h2>
                <button
                  type="button"
                  onClick={() => setView('explore')}
                  className="text-xs font-medium text-[var(--accent-soft)] hover:underline"
                >
                  See all
                </button>
              </div>
              {usersLoading && allUsers.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">Loading registered users...</p>
              ) : usersError && allUsers.length === 0 ? (
                <p className="text-xs text-red-400">{usersError}</p>
              ) : suggestedUsers.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  No new user suggestions right now. Invite friends or explore Communities.
                </p>
              ) : (
                <div className="space-y-3">
                  {suggestedUsers.map((u) => (
                    <div key={u.uid} className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openProfile(u.uid)}
                        className="flex items-center gap-2.5 min-w-0 text-left"
                      >
                        <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="sm" orbitRing={false} />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)] truncate hover:text-[var(--accent-soft)]">
                            {u.displayName}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">@{u.username}</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isGuestActive) {
                            setAuthPromptReason('follow people');
                            return;
                          }
                          void followUser(currentUser, u.uid);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-[var(--accent-tint)] hover:bg-[var(--accent-primary)] text-[var(--accent-soft)] hover:text-[var(--button-primary-text)] text-xs font-medium inline-flex items-center gap-1 transition-colors shrink-0"
                      >
                        <UserPlus className="w-3 h-3" />
                        Follow
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Trending Topics (Computed strictly from real posts) */}
            <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-5">
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)] mb-3">Trending topics</h2>
              {trendingTopics.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Topics will appear here as people publish posts with #hashtags.
                </p>
              ) : (
                <div className="space-y-2">
                  {trendingTopics.map(([tag, count]) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => openExploreWithQuery(`#${tag}`)}
                      className="w-full flex items-center justify-between text-left hover:bg-[var(--bg-card-elevated)] px-2.5 py-1.5 rounded-xl transition-colors"
                    >
                      <span className="text-xs font-medium text-[var(--accent-soft)]">#{tag}</span>
                      <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {count} {count === 1 ? 'post' : 'posts'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Recommended Communities */}
            <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">Communities</h2>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCommunityId(null);
                    setView('circles');
                  }}
                  className="text-xs font-medium text-[var(--accent-soft)] hover:underline"
                >
                  Browse
                </button>
              </div>
              {communities.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  No communities created yet. Start the first public space!
                </p>
              ) : (
                <div className="space-y-2">
                  {communities.slice(0, 4).map((circle) => (
                    <button
                      key={circle.id}
                      type="button"
                      onClick={() => openCommunity(circle.id)}
                      className="w-full flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-card-elevated)] p-2 rounded-xl transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{circle.name}</p>
                        <p className="text-[11px] text-[var(--text-secondary)] truncate tabular-nums">
                          {circle.membersCount} {circle.membersCount === 1 ? 'member' : 'members'} · {circle.category}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Mobile 6-Option Bottom Navigation: Messages | Discover | Communities | Live | Gaming | Profile */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-[var(--bg-sidebar)]/95 backdrop-blur-md border-t border-[var(--border-color)] grid grid-cols-6 items-center px-1"
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active =
            view === item.id &&
            (item.id !== 'profile' || selectedProfileUid === currentUser.uid || !selectedProfileUid);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'circles') setSelectedCommunityId(null);
                if (item.id === 'profile') setSelectedProfileUid(currentUser.uid);
                setView(item.id);
              }}
              className={`relative flex flex-col items-center justify-center min-h-[48px] h-full gap-0.5 transition-colors ${
                active ? 'text-[var(--accent-soft)]' : 'text-[#8C8A9B] hover:text-[var(--text-primary)]'
              }`}
            >
              <div
                className={`px-2.5 py-1 rounded-full transition-colors ${
                  active ? 'bg-[var(--accent-tint)]' : ''
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
              </div>
              <span className={`text-[10px] tracking-tight whitespace-nowrap ${active ? 'font-semibold' : 'font-medium'}`}>
                {item.label}
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="absolute top-1.5 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent-primary)] text-[var(--button-primary-text)] text-[9px] font-bold tabular-nums inline-flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <CreatePostModal
        open={createPostOpen && !isGuestActive}
        currentUser={currentUser}
        onClose={() => setCreatePostOpen(false)}
      />

      <ReportModal
        reporterId={currentUser.uid}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />

      {authPromptReason && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Account required
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                  You are currently browsing ORBIT as a guest. Sign in or create an account to {authPromptReason}. Your registered data stays separate from guest browsing.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setAuthPromptReason(null)}
                className="p-1.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-background)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleGoToSignIn}
                className="w-full py-2.5 px-4 rounded-xl orbit-gradient-btn text-white text-sm font-medium transition-colors"
              >
                Sign in / Create Account
              </button>
              <button
                type="button"
                onClick={() => setAuthPromptReason(null)}
                className="w-full py-2.5 px-4 rounded-xl border border-[var(--border-color)] bg-[var(--input-background)] hover:bg-[var(--hover-background)] text-xs font-medium text-[var(--text-body)] transition-colors"
              >
                Continue browsing as Guest
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <OrbitShell />
    </ErrorBoundary>
  );
}
