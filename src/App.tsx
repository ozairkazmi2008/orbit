import React from 'react';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Bell,
  Compass,
  Gamepad2,
  Home,
  Loader2,
  Mail,
  Orbit,
  Plus,
  Search,
  Settings,
  User as UserIcon,
  UserPlus,
  Users,
} from 'lucide-react';
import { initAnalytics, setAnalyticsUserId, trackPageView } from './lib/analytics';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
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
import { formatReadableError } from './lib/validation';
import type {
  Community,
  Conversation,
  NotificationItem,
  OrbitView,
  Post,
  Story,
  UserPrivateInfo,
  UserPublic,
} from './types/orbit';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreView } from './components/ExploreView';
import { GamingHubView } from './components/gaming/GamingHubView';
import { GravityCirclesView } from './components/GravityCirclesView';
import { MessagesView } from './components/MessagesView';
import { CreatePostModal, ReportModal } from './components/Modals';
import { NotificationsView } from './components/NotificationsView';
import { EmptyState, OrbitAvatar, OrbitItCameraLogo, OrbitLogoMark } from './components/OrbitBrand';
import { OrbitItView } from './components/OrbitItView';
import { PostCard } from './components/PostCard';
import { PostComposer } from './components/PostComposer';
import { ProfileSetupWizard } from './components/ProfileSetupWizard';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import { StoriesBar } from './components/StoriesBar';

function OrbitShell() {
  const [authReady, setAuthReady] = React.useState(false);
  const [authUser, setAuthUser] = React.useState<FirebaseUser | null>(null);
  const [realCurrentUser, setRealCurrentUser] = React.useState<UserPublic | null>(null);
  const [isGuestMode, setIsGuestMode] = React.useState<boolean>(
    () => localStorage.getItem('orbit_guest_mode') === '1'
  );

  const guestUser: UserPublic = React.useMemo(() => ({
    uid: authUser?.uid || 'guest_user_' + Math.random().toString(36).slice(2, 9),
    username: 'guest_explorer',
    displayName: 'Guest Explorer',
    bio: 'Exploring ORBIT in guest mode',
    location: '',
    website: '',
    avatarUrl: '',
    coverUrl: '',
    interests: ['Explore', 'Gaming', 'Community'],
    isPrivate: false,
    followersCount: 0,
    followingCount: 0,
    postsCount: 0,
    profileCompleted: true,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  }), [authUser]);

  const currentUser = realCurrentUser || (isGuestMode ? guestUser : null);
  const effectiveAuthUser = authUser || ({
    uid: currentUser?.uid || 'guest_user',
    email: 'guest@orbiting.devs.surf',
    emailVerified: false,
    isAnonymous: true,
  } as unknown as FirebaseUser);
  const [privateInfo, setPrivateInfo] = React.useState<UserPrivateInfo | null>(null);
  const [loadingProfile, setLoadingProfile] = React.useState(false);
  const [editingProfile, setEditingProfile] = React.useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = React.useState(false);

  // Navigation & selections
  const [view, setView] = React.useState<OrbitView>('home');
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
  const [stories, setStories] = React.useState<Story[]>([]);
  const [communities, setCommunities] = React.useState<Community[]>([]);
  const [joinedCommunityIds, setJoinedCommunityIds] = React.useState<Set<string>>(new Set());
  const [followingIds, setFollowingIds] = React.useState<Set<string>>(new Set());
  const [bookmarkedPostIds, setBookmarkedPostIds] = React.useState<Set<string>>(new Set());
  const [blockedUserIds, setBlockedUserIds] = React.useState<Set<string>>(new Set());
  const [mutedUserIds, setMutedUserIds] = React.useState<Set<string>>(new Set());
  const [conversations, setConversations] = React.useState<Conversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = React.useState(true);
  const [conversationsError, setConversationsError] = React.useState('');
  const [pendingConversation, setPendingConversation] = React.useState<Conversation | null>(null);
  const [notifications, setNotifications] = React.useState<NotificationItem[]>([]);

  const [viewedExternalUser, setViewedExternalUser] = React.useState<UserPublic | null>(null);

  const isAccountVerified = React.useCallback((user: FirebaseUser | null): boolean => {
    if (!user) return false;
    return user.emailVerified || user.providerData.some((p) => p.providerId === 'google.com');
  }, []);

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
    } catch (err) {
      console.error('Failed to ensure authenticated user profile:', err);
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  // Initialize Google Analytics 4
  React.useEffect(() => {
    void initAnalytics();
  }, []);

  // Auth Readiness Gate
  React.useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (isAccountVerified(user)) {
        void loadAuthenticatedProfile(user!);
      } else {
        clearAuthorizedChatMediaCache();
        setRealCurrentUser(null);
        setPrivateInfo(null);
        setView('home');
        setSelectedProfileUid(null);
        setSelectedCommunityId(null);
        setSelectedConversationId(null);
        setPendingConversation(null);
        setViewedExternalUser(null);
        setConversations([]);
        setNotifications([]);
        setPublicPosts([]);
        setOwnPosts([]);
        setStories([]);
        setFollowingIds(new Set());
        setBookmarkedPostIds(new Set());
        setBlockedUserIds(new Set());
        setMutedUserIds(new Set());
        setJoinedCommunityIds(new Set());
        setAllUsers([]);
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

  // Subscribe to live Firestore state ONLY when authReady && verified && profile exists
  const uid = isAccountVerified(authUser) && currentUser ? currentUser.uid : null;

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

    // 2. Registered users directory (no orderBy so docs without createdAt are never omitted)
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

    // 3. Public posts (sorted client-side to avoid composite index dependency)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('visibility', '==', 'public'), limit(60)),
        (snap) => {
          setPublicPosts(snap.docs.map((d) => d.data() as Post));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
      )
    );

    // 4. Own posts (includes followers-only / community posts authored by current user)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('authorId', '==', uid), limit(50)),
        (snap) => {
          setOwnPosts(snap.docs.map((d) => d.data() as Post));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
      )
    );

    // 5. Stories
    unsubs.push(
      onSnapshot(
        query(collection(db, 'stories'), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          setStories(snap.docs.map((d) => d.data() as Story));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'stories')
      )
    );

    // 6. Gravity Circles
    unsubs.push(
      onSnapshot(
        query(collection(db, 'communities'), limit(50)),
        (snap) => {
          setCommunities(snap.docs.map((d) => d.data() as Community));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'communities')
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
            const ta = a.lastMessageAt ? a.lastMessageAt.toMillis() : 0;
            const tb = b.lastMessageAt ? b.lastMessageAt.toMillis() : 0;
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
    if (feedFilter === 'following') {
      return allPosts.filter(
        (p) => p.authorId === currentUser.uid || followingIds.has(p.authorId)
      );
    }
    return allPosts;
  }, [allPosts, feedFilter, currentUser, followingIds]);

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
      explore: { path: '/explore', title: 'ORBIT — Explore' },
      'orbit-it': { path: '/orbit-it', title: 'ORBIT — ORBIT IT' },
      circles: {
        path: selectedCommunityId ? `/circles/${selectedCommunityId}` : '/circles',
        title: 'ORBIT — Gravity Circles',
      },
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

  // Loading gate
  if (!authReady || (isAccountVerified(authUser) && loadingProfile && !currentUser)) {
    return (
      <div className="min-h-screen bg-[#FFFDFB] flex flex-col items-center justify-center gap-3">
        <OrbitLogoMark size={38} />
        <Loader2 className="w-5 h-5 text-[#D85465] animate-spin" />
      </div>
    );
  }

  // Unauthenticated or unverified email gate (unless guest mode)
  if ((!authUser || !isAccountVerified(authUser)) && !isGuestMode) {
    return (
      <AuthScreen
        unverifiedUser={authUser && !isAccountVerified(authUser) ? authUser : null}
        onVerifiedRefresh={handleVerifiedRefresh}
        onContinueAsGuest={() => {
          localStorage.setItem('orbit_guest_mode', '1');
          setIsGuestMode(true);
        }}
      />
    );
  }

  // Profile Setup Wizard (first-time onboarding or explicit Edit Profile)
  if (!currentUser || editingProfile || needsOnboarding) {
    return (
      <ProfileSetupWizard
        authUser={effectiveAuthUser}
        existingProfile={currentUser}
        existingPrivate={privateInfo}
        isEditingExisting={Boolean(currentUser && editingProfile)}
        onComplete={async () => {
          localStorage.setItem(`orbit_onboarding_seen_${effectiveAuthUser.uid}`, '1');
          setOnboardingDismissed(true);
          setEditingProfile(false);
          if (authUser) {
            await loadAuthenticatedProfile(authUser);
          }
        }}
        onCancel={currentUser && editingProfile ? () => setEditingProfile(false) : undefined}
      />
    );
  }

  const viewedProfileUser =
    allUsers.find((u) => u.uid === (selectedProfileUid || currentUser.uid)) ||
    (viewedExternalUser && viewedExternalUser.uid === selectedProfileUid ? viewedExternalUser : null) ||
    currentUser;

  const navItems: Array<{
    id: OrbitView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'orbit-it', label: 'ORBIT IT', icon: Orbit },
    { id: 'circles', label: 'Gravity Circles', icon: Users },
    { id: 'messages', label: 'Messages', icon: Mail, badge: unreadMessagesCount },
    { id: 'gaming', label: 'Gaming', icon: Gamepad2 },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotificationsCount },
    { id: 'profile', label: 'Profile', icon: UserIcon },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const mobileNavItems: Array<{
    id: OrbitView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'orbit-it', label: 'ORBIT IT', icon: Orbit },
    { id: 'circles', label: 'Circles', icon: Users },
    { id: 'messages', label: 'Messages', icon: Mail, badge: unreadMessagesCount },
  ];

  return (
    <div className="min-h-screen bg-[#FFFDFB] text-[#1B1718]">
      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-[#FFFDFB]/95 backdrop-blur-md border-b border-[#EDE1E3] px-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setView('home')}
          className="inline-flex items-center gap-2 min-h-[44px]"
        >
          <OrbitLogoMark size={26} />
          <span className="font-display text-base font-bold tracking-tight text-[#1B1718]">ORBIT</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="ORBIT Gaming"
            onClick={() => setView('gaming')}
            className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition-colors ${
              view === 'gaming'
                ? 'bg-[#FCEAEA] border-[#D85465] text-[#C24253]'
                : 'border-[#EDE1E3] bg-white hover:bg-[#FDF5F6] text-[#1B1718]'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Create post"
            onClick={() => setCreatePostOpen(true)}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white flex items-center justify-center transition-colors shadow-2xs"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => setView('notifications')}
            className="relative min-h-[40px] min-w-[40px] rounded-xl border border-[#EDE1E3] bg-white hover:bg-[#FDF5F6] flex items-center justify-center text-[#1B1718] transition-colors"
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full bg-[#D85465] text-white text-[10px] font-bold tabular-nums">
                {unreadNotificationsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label="Profile"
            onClick={() => openProfile(currentUser.uid)}
            className="rounded-full min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <OrbitAvatar src={currentUser.avatarUrl} name={currentUser.displayName} size="sm" />
          </button>
        </div>
      </header>

      {/* Main 3-Column Desktop Container */}
      <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-5 lg:py-7 pb-24 lg:pb-12 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-start">
        {/* Left Navigation Sidebar (Desktop) */}
        <aside className="hidden lg:flex lg:col-span-3 xl:col-span-2 flex-col justify-between sticky top-6 bg-white border border-[#EDE1E3] rounded-2xl p-4 min-h-[calc(100vh-3.5rem)] shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
          <div>
            <button
              type="button"
              onClick={() => setView('home')}
              className="flex items-center gap-2.5 px-2.5 py-2 mb-6"
            >
              <OrbitLogoMark size={30} />
              <span className="font-display text-xl font-bold tracking-tight text-[#1B1718]">
                ORBIT
              </span>
            </button>

            <nav aria-label="Primary navigation" className="space-y-1">
              {navItems.map((item) => {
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
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#FCEAEA] text-[#C24253]'
                        : 'text-[#1B1718] hover:bg-[#FDF5F6]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      {item.id === 'orbit-it' ? (
                        <OrbitItCameraLogo size={24} animated />
                      ) : (
                        <Icon className="w-4 h-4 shrink-0" />
                      )}
                      <span className={item.id === 'orbit-it' ? 'font-display font-bold tracking-tight' : ''}>
                        {item.label}
                      </span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#D85465] text-white text-[10px] font-semibold tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => setCreatePostOpen(true)}
              className="mt-5 w-full py-2.5 px-4 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shadow-2xs"
            >
              <Plus className="w-4 h-4" />
              Create Post
            </button>
          </div>

          <button
            type="button"
            onClick={() => openProfile(currentUser.uid)}
            className="mt-6 pt-4 border-t border-[#EDE1E3] flex items-center gap-2.5 text-left hover:opacity-85 transition-opacity"
          >
            <OrbitAvatar src={currentUser.avatarUrl} name={currentUser.displayName} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1B1718] truncate">
                {currentUser.displayName}
              </p>
              <p className="text-[11px] text-[#6E6265] truncate">@{currentUser.username}</p>
            </div>
          </button>
        </aside>

        {/* Central Main Column */}
        <main className={view === 'messages' || view === 'orbit-it' || view === 'gaming' ? 'lg:col-span-9 xl:col-span-10 min-w-0' : 'lg:col-span-6 xl:col-span-7 min-w-0 space-y-5'}>
          {view === 'home' && (
            <>
              <StoriesBar
                currentUser={currentUser}
                stories={stories}
                followingIds={followingIds}
              />

              <PostComposer currentUser={currentUser} />

              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-1 p-1 bg-white border border-[#EDE1E3] rounded-xl shadow-[0_1px_6px_-2px_rgba(38,22,26,0.04)]">
                  <button
                    type="button"
                    onClick={() => setFeedFilter('all')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      feedFilter === 'all'
                        ? 'bg-[#FCEAEA] text-[#C24253]'
                        : 'text-[#6E6265] hover:text-[#1B1718]'
                    }`}
                  >
                    All updates
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedFilter('following')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      feedFilter === 'following'
                        ? 'bg-[#FCEAEA] text-[#C24253]'
                        : 'text-[#6E6265] hover:text-[#1B1718]'
                    }`}
                  >
                    Following
                  </button>
                </div>
              </div>

              {homeFeedPosts.length === 0 ? (
                <EmptyState
                  title="Your Orbit starts here."
                  description="Follow people and Gravity Circles to see their updates, or share your first post above."
                  illustration="feed"
                  action={
                    <button
                      type="button"
                      onClick={() => setView('explore')}
                      className="px-4 py-2.5 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
                    >
                      <Compass className="w-4 h-4" />
                      Discover people &amp; circles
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
                      onOpenProfile={openProfile}
                      onOpenCommunity={openCommunity}
                      onSearchTag={openExploreWithQuery}
                      onReportPost={(p) =>
                        setReportTarget({
                          type: 'post',
                          id: p.id,
                          label: `Post by @${p.authorUsername}`,
                        })
                      }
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
              initialQuery={exploreQuery}
              onRefreshUsers={refreshUsers}
              onOpenProfile={openProfile}
              onOpenCommunity={openCommunity}
              onReportPost={(p) =>
                setReportTarget({
                  type: 'post',
                  id: p.id,
                  label: `Post by @${p.authorUsername}`,
                })
              }
            />
          )}

          {view === 'orbit-it' && (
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
              onBackHome={() => setView('home')}
            />
          )}

          {view === 'circles' && (
            <GravityCirclesView
              currentUser={currentUser}
              communities={communities}
              selectedCommunityId={selectedCommunityId}
              onSelectCommunity={setSelectedCommunityId}
              bookmarkedPostIds={bookmarkedPostIds}
              onOpenProfile={openProfile}
              onSearchTag={openExploreWithQuery}
              onReportPost={(p) =>
                setReportTarget({
                  type: 'post',
                  id: p.id,
                  label: `Post by @${p.authorUsername}`,
                })
              }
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
              blockedUserIds={blockedUserIds}
              onOpenProfile={openProfile}
              onReportUser={(targetUid, label) =>
                setReportTarget({ type: 'user', id: targetUid, label })
              }
            />
          )}

          {view === 'gaming' && (
            <GamingHubView
              currentUser={currentUser}
              allUsers={allUsers}
              followingIds={followingIds}
              blockedUserIds={blockedUserIds}
              onReportUser={(targetUid, label) =>
                setReportTarget({ type: 'user', id: targetUid, label })
              }
            />
          )}

          {view === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onOpenProfile={openProfile}
              onOpenCommunity={openCommunity}
              onOpenConversation={openConversation}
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
              onEditProfile={() => setEditingProfile(true)}
              onOpenProfile={openProfile}
              onOpenCommunity={openCommunity}
              onOpenConversation={openConversation}
              onExploreTopic={openExploreWithQuery}
              onReportPost={(p) =>
                setReportTarget({
                  type: 'post',
                  id: p.id,
                  label: `Post by @${p.authorUsername}`,
                })
              }
              onReportUser={(targetUid, label) =>
                setReportTarget({ type: 'user', id: targetUid, label })
              }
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
              isGuest={isGuestMode}
              onExitGuest={() => {
                localStorage.removeItem('orbit_guest_mode');
                setIsGuestMode(false);
                void signOut(auth);
              }}
            />
          )}
        </main>

        {/* Right Discovery Sidebar (Desktop) */}
        {view !== 'messages' && view !== 'orbit-it' && view !== 'gaming' && (
          <aside className="hidden lg:block lg:col-span-3 space-y-5 sticky top-6">
            {/* Global Search Box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                openExploreWithQuery(headerSearch);
              }}
              className="relative"
            >
              <Search className="w-4 h-4 text-[#6E6265] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder="Search ORBIT..."
                className="w-full pl-9 pr-4 py-2.5 rounded-2xl border border-[#EDE1E3] bg-white text-sm text-[#1B1718] placeholder:text-[#6E6265]/70 shadow-[0_2px_12px_-4px_rgba(38,22,26,0.04)] focus:border-[#D85465] focus:outline-none"
              />
            </form>

            {/* Suggested Connections (Real registered users only) */}
            <div className="bg-white border border-[#EDE1E3] rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
              <div className="flex items-center justify-between mb-3.5">
                <h2 className="font-display text-sm font-bold text-[#1B1718]">People on ORBIT</h2>
                <button
                  type="button"
                  onClick={() => setView('explore')}
                  className="text-xs font-medium text-[#C44556] hover:underline"
                >
                  See all
                </button>
              </div>
              {usersLoading && allUsers.length === 0 ? (
                <p className="text-xs text-[#6E6265]">Loading registered users...</p>
              ) : usersError && allUsers.length === 0 ? (
                <p className="text-xs text-red-600">{usersError}</p>
              ) : suggestedUsers.length === 0 ? (
                <p className="text-xs text-[#6E6265] leading-relaxed">
                  No new user suggestions right now. Invite friends or explore Gravity Circles.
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
                          <p className="text-xs font-semibold text-[#1B1718] truncate hover:text-[#C44556]">
                            {u.displayName}
                          </p>
                          <p className="text-[11px] text-[#6E6265] truncate">@{u.username}</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void followUser(currentUser, u.uid)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#FCEAEA] hover:bg-[#D85465] text-[#C24253] hover:text-white text-xs font-medium inline-flex items-center gap-1 transition-colors shrink-0"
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
            <div className="bg-white border border-[#EDE1E3] rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
              <h2 className="font-display text-sm font-bold text-[#1B1718] mb-3">Trending topics</h2>
              {trendingTopics.length === 0 ? (
                <p className="text-xs text-[#6E6265] leading-relaxed">
                  Topics will appear here as people publish posts with #hashtags.
                </p>
              ) : (
                <div className="space-y-2">
                  {trendingTopics.map(([tag, count]) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => openExploreWithQuery(`#${tag}`)}
                      className="w-full flex items-center justify-between text-left hover:bg-[#FDF5F6] px-2.5 py-1.5 rounded-xl transition-colors"
                    >
                      <span className="text-xs font-medium text-[#C44556]">#{tag}</span>
                      <span className="text-[11px] text-[#6E6265] tabular-nums">
                        {count} {count === 1 ? 'post' : 'posts'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Recommended Gravity Circles (Real communities only) */}
            <div className="bg-white border border-[#EDE1E3] rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-sm font-bold text-[#1B1718]">Gravity Circles</h2>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCommunityId(null);
                    setView('circles');
                  }}
                  className="text-xs font-medium text-[#C44556] hover:underline"
                >
                  Browse
                </button>
              </div>
              {communities.length === 0 ? (
                <p className="text-xs text-[#6E6265] leading-relaxed">
                  No Gravity Circles created yet. Start the first community!
                </p>
              ) : (
                <div className="space-y-2">
                  {communities.slice(0, 4).map((circle) => (
                    <button
                      key={circle.id}
                      type="button"
                      onClick={() => openCommunity(circle.id)}
                      className="w-full flex items-center justify-between gap-2 text-left hover:bg-[#FDF5F6] p-2 rounded-xl transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1B1718] truncate">{circle.name}</p>
                        <p className="text-[11px] text-[#6E6265] truncate tabular-nums">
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

      {/* Mobile 5-Item Bottom Navigation (Explore | ORBIT IT | Circles) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#FFFDFB]/95 backdrop-blur-md border-t border-[#EDE1E3] grid grid-cols-5 items-center"
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          if (item.id === 'orbit-it') {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView('orbit-it')}
                aria-label="Open ORBIT IT camera"
                className={`relative flex flex-col items-center justify-center h-full -mt-3 gap-0.5 ${
                  active ? 'text-[#C24253]' : 'text-[#D85465]'
                }`}
              >
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm border transition-transform active:scale-95 ${
                    active
                      ? 'bg-[#FCEAEA] border-[#D85465]'
                      : 'bg-white border-[#EDE1E3]'
                  }`}
                >
                  <OrbitItCameraLogo size={38} animated />
                </div>
                <span className="text-[9px] font-display font-bold tracking-tight">
                  ORBIT IT
                </span>
              </button>
            );
          }
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'circles') setSelectedCommunityId(null);
                setView(item.id);
              }}
              className={`relative flex flex-col items-center justify-center h-full gap-1 ${
                active ? 'text-[#C24253]' : 'text-[#6E6265]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium">{item.label}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="absolute top-2 right-4 px-1 rounded-full bg-[#D85465] text-white text-[9px] font-bold tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <CreatePostModal
        open={createPostOpen}
        currentUser={currentUser}
        onClose={() => setCreatePostOpen(false)}
      />

      <ReportModal
        reporterId={currentUser.uid}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />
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
