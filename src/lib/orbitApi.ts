import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { trackEvent } from './analytics';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  copyChatMediaForForward,
  deleteAuthorizedChatMedia,
  uploadOrbitChatMedia,
} from './media';
import { attributeReferralAfterAuth } from './referralApi';
import {
  extractHashtags,
  extractMentions,
  isValidUsername,
  normalizeUsername,
  sanitizeMediaUrl,
  sanitizeWebsiteUrl,
  toSlug,
  VALIDATION_LIMITS,
} from './validation';
import type {
  ChatMessageType,
  Community,
  Conversation,
  ConversationParticipantMeta,
  Message,
  NotificationType,
  Post,
  SnapViewMode,
  UserPrivateInfo,
  UserPublic,
} from '../types/orbit';

export async function checkUsernameAvailable(rawUsername: string): Promise<boolean> {
  const username = normalizeUsername(rawUsername);
  if (!isValidUsername(username)) return false;
  try {
    const snap = await getDoc(doc(db, 'usernames', username));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${username}`);
  }
}

export async function getUserPublic(uid: string): Promise<UserPublic | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserPublic) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function getUserPrivateInfo(uid: string): Promise<UserPrivateInfo | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    return snap.exists() ? (snap.data() as UserPrivateInfo) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/private/info`);
  }
}

export function isDiscoverableUserRecord(record: unknown): record is UserPublic {
  if (!record || typeof record !== 'object') return false;
  const u = record as UserPublic & { disabled?: unknown; deleted?: unknown; status?: unknown };
  if (u.disabled === true || u.deleted === true || u.status === 'deleted' || u.status === 'disabled') {
    return false;
  }
  return (
    typeof u.uid === 'string' &&
    u.uid.trim().length > 0 &&
    typeof u.username === 'string' &&
    u.username.trim().length > 0
  );
}

function normalizeUserRecord(u: UserPublic): UserPublic {
  return {
    ...u,
    displayName:
      typeof u.displayName === 'string' && u.displayName.trim().length > 0
        ? u.displayName.trim()
        : u.username,
    bio: typeof u.bio === 'string' ? u.bio : '',
    location: typeof u.location === 'string' ? u.location : '',
    website: typeof u.website === 'string' ? u.website : '',
    avatarUrl: typeof u.avatarUrl === 'string' ? u.avatarUrl : '',
    coverUrl: typeof u.coverUrl === 'string' ? u.coverUrl : '',
    interests: Array.isArray(u.interests) ? u.interests : [],
    isPrivate: Boolean(u.isPrivate),
    followersCount: typeof u.followersCount === 'number' ? u.followersCount : 0,
    followingCount: typeof u.followingCount === 'number' ? u.followingCount : 0,
    postsCount: typeof u.postsCount === 'number' ? u.postsCount : 0,
    profileCompleted: Boolean(u.profileCompleted),
  };
}

export function deduplicateUsers(users: UserPublic[]): UserPublic[] {
  const map = new Map<string, UserPublic>();
  for (const u of users) {
    if (isDiscoverableUserRecord(u) && !map.has(u.uid)) {
      map.set(u.uid, normalizeUserRecord(u));
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    const ta = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
    const tb = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
    return tb - ta;
  });
}

async function generateUniqueUsername(authUser: FirebaseUser): Promise<string> {
  const emailLocal = authUser.email ? authUser.email.split('@')[0] : '';
  const fromEmail = normalizeUsername(emailLocal);
  const fromName = normalizeUsername(authUser.displayName || '');
  const uidTag = authUser.uid.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 5) || 'user';

  let base = fromEmail.length >= 3 ? fromEmail : fromName.length >= 3 ? fromName : `orbit_${uidTag}`;
  if (base.length < VALIDATION_LIMITS.USERNAME_MIN) {
    base = `${base}_${uidTag}`.slice(0, VALIDATION_LIMITS.USERNAME_MAX);
  }

  const candidates = [
    base,
    `${base.slice(0, 23)}_${uidTag}`,
    `${base.slice(0, 21)}_${uidTag}_${Math.floor(10 + Math.random() * 89)}`,
    `orbit_${uidTag}_${Math.floor(100 + Math.random() * 899)}`,
  ];

  for (const candidate of candidates) {
    const clean = normalizeUsername(candidate);
    if (!isValidUsername(clean)) continue;
    try {
      const avail = await checkUsernameAvailable(clean);
      if (avail) return clean;
    } catch {
      // Try next candidate
    }
  }

  return normalizeUsername(`orbit_${uidTag}_${Date.now().toString(36).slice(-4)}`);
}

export async function ensureUserProfileForAuthUser(
  authUser: FirebaseUser
): Promise<{ profile: UserPublic; privateInfo: UserPrivateInfo | null }> {
  const existingPublic = await getUserPublic(authUser.uid);
  if (existingPublic) {
    let priv = await getUserPrivateInfo(authUser.uid).catch(() => null);
    const verified =
      authUser.emailVerified ||
      authUser.providerData.some((p) => p.providerId === 'google.com');
    if (!priv && verified) {
      try {
        await setDoc(doc(db, 'users', authUser.uid, 'private', 'info'), {
          uid: authUser.uid,
          email: (authUser.email || '').trim().slice(0, 160),
          dob: '',
          showDob: false,
          allowMessagesFrom: 'everyone',
          updatedAt: serverTimestamp(),
        });
        priv = await getUserPrivateInfo(authUser.uid).catch(() => null);
      } catch {
        // Non-fatal if private info sync is deferred
      }
    }
    return { profile: normalizeUserRecord(existingPublic), privateInfo: priv };
  }

  // Account authenticated in Firebase Auth (e.g. Google Sign-In) without a Firestore profile yet
  let pendingName = '';
  let pendingUsername = '';
  let pendingReferralCode = '';
  try {
    const raw =
      localStorage.getItem(`orbit_pending_reg_${authUser.uid}`) ||
      sessionStorage.getItem(`orbit_pending_reg_${authUser.uid}`);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        displayName?: string;
        username?: string;
        referralCode?: string;
      };
      pendingName = (parsed.displayName || '').trim();
      pendingUsername = normalizeUsername(parsed.username || '');
      pendingReferralCode = (parsed.referralCode || '').trim();
    }
  } catch {
    // Ignore storage parse issues
  }

  const fallbackName =
    pendingName ||
    (authUser.displayName || '').trim() ||
    (authUser.email ? authUser.email.split('@')[0] : '') ||
    'ORBIT Member';

  let chosenUsername = '';
  if (isValidUsername(pendingUsername)) {
    try {
      const avail = await checkUsernameAvailable(pendingUsername);
      if (avail) chosenUsername = pendingUsername;
    } catch {
      chosenUsername = '';
    }
  }
  if (!chosenUsername) {
    chosenUsername = await generateUniqueUsername(authUser);
  }

  try {
    const created = await claimUsernameAndCreateProfile({
      uid: authUser.uid,
      email: authUser.email || '',
      displayName: fallbackName.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX),
      username: chosenUsername,
      avatarUrl: sanitizeMediaUrl(authUser.photoURL || ''),
      profileCompleted: false,
    });
    const priv = await getUserPrivateInfo(authUser.uid).catch(() => null);
    return { profile: normalizeUserRecord(created), privateInfo: priv };
  } catch (err) {
    // Handle concurrent creation race cleanly by re-reading profile
    const retryPub = await getUserPublic(authUser.uid).catch(() => null);
    if (retryPub) {
      const retryPriv = await getUserPrivateInfo(authUser.uid).catch(() => null);
      return { profile: normalizeUserRecord(retryPub), privateInfo: retryPriv };
    }
    throw err;
  }
}

export async function fetchRegisteredUsers(maxResults = 150): Promise<UserPublic[]> {
  try {
    // Query without orderBy('createdAt') so no user doc lacking createdAt is ever omitted by Firestore
    const snap = await getDocs(query(collection(db, 'users'), limit(maxResults)));
    return deduplicateUsers(snap.docs.map((d) => d.data() as UserPublic));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function searchRegisteredUsers(
  rawQuery: string,
  maxResults = 150
): Promise<UserPublic[]> {
  const cleanTerm = rawQuery.trim().toLowerCase().replace(/^@/, '').replace(/^#/, '');
  if (!cleanTerm) {
    return fetchRegisteredUsers(maxResults);
  }

  const results: UserPublic[] = [];
  const handleCandidate = normalizeUsername(cleanTerm);

  const tasks: Array<Promise<void>> = [];

  if (isValidUsername(handleCandidate)) {
    tasks.push(
      getDoc(doc(db, 'usernames', handleCandidate))
        .then(async (resSnap) => {
          if (resSnap.exists()) {
            const targetUid = resSnap.data().uid as string;
            const userDoc = await getUserPublic(targetUid);
            if (userDoc && isDiscoverableUserRecord(userDoc)) {
              results.push(userDoc);
            }
          }
        })
        .catch(() => {})
    );
  }

  tasks.push(
    fetchRegisteredUsers(maxResults).then((all) => {
      for (const u of all) {
        const matches =
          u.username.toLowerCase().includes(cleanTerm) ||
          u.displayName.toLowerCase().includes(cleanTerm) ||
          (u.bio || '').toLowerCase().includes(cleanTerm) ||
          (u.location || '').toLowerCase().includes(cleanTerm) ||
          (u.interests || []).some((i) => i.toLowerCase().includes(cleanTerm));
        if (matches) {
          results.push(u);
        }
      }
    })
  );

  await Promise.all(tasks);
  return deduplicateUsers(results);
}

export async function claimUsernameAndCreateProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  username: string;
  bio?: string;
  location?: string;
  website?: string;
  avatarUrl?: string;
  coverUrl?: string;
  interests?: string[];
  dob?: string;
  showDob?: boolean;
  profileCompleted?: boolean;
}): Promise<UserPublic> {
  const username = normalizeUsername(params.username);
  if (!isValidUsername(username)) {
    throw new Error('Username must be 3–30 characters using lowercase letters, numbers, or underscores.');
  }
  const displayName = params.displayName.trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX);
  if (!displayName) {
    throw new Error('Display name is required.');
  }

  const usernameRef = doc(db, 'usernames', username);
  const userRef = doc(db, 'users', params.uid);
  const privateRef = doc(db, 'users', params.uid, 'private', 'info');

  if (auth.currentUser && auth.currentUser.uid === params.uid) {
    await auth.currentUser.getIdToken(true);
  }

  try {
    await runTransaction(db, async (tx) => {
      const existingUsername = await tx.get(usernameRef);
      if (existingUsername.exists() && existingUsername.data().uid !== params.uid) {
        throw new Error('This username is already taken. Please choose another.');
      }

      const existingUser = await tx.get(userRef);
      if (existingUser.exists()) {
        throw new Error('Profile already exists for this account.');
      }

      const now = serverTimestamp();
      tx.set(usernameRef, {
        uid: params.uid,
        username,
        createdAt: now,
      });

      tx.set(userRef, {
        uid: params.uid,
        username,
        displayName,
        bio: (params.bio || '').trim().slice(0, VALIDATION_LIMITS.BIO_MAX),
        location: (params.location || '').trim().slice(0, VALIDATION_LIMITS.LOCATION_MAX),
        website: sanitizeWebsiteUrl(params.website || ''),
        avatarUrl: sanitizeMediaUrl(params.avatarUrl || ''),
        coverUrl: sanitizeMediaUrl(params.coverUrl || ''),
        interests: (params.interests || [])
          .map((i) => i.trim().slice(0, VALIDATION_LIMITS.INTEREST_LEN_MAX))
          .filter(Boolean)
          .slice(0, VALIDATION_LIMITS.INTERESTS_MAX),
        isPrivate: false,
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        profileCompleted: Boolean(params.profileCompleted),
        createdAt: now,
        updatedAt: now,
      });

      tx.set(privateRef, {
        uid: params.uid,
        email: params.email.trim().slice(0, 160),
        dob: (params.dob || '').trim().slice(0, 20),
        showDob: Boolean(params.showDob),
        allowMessagesFrom: 'everyone',
        updatedAt: now,
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already taken') ||
        error.message.includes('already exists') ||
        error.message.includes('Username must'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }

  const created = await getUserPublic(params.uid);
  if (!created) throw new Error('Profile creation could not be confirmed.');
  // Attribute referral on first verified signup (never overwrites existing attribution)
  let pendingCode = '';
  try {
    const raw = localStorage.getItem(`orbit_pending_reg_${params.uid}`);
    if (raw) {
      const parsed = JSON.parse(raw) as { referralCode?: string };
      pendingCode = parsed.referralCode || '';
    }
  } catch {
    // ignore parse error
  }
  void attributeReferralAfterAuth(created, pendingCode || undefined);
  return created;
}

export async function updateUserProfile(
  currentProfile: UserPublic,
  updates: {
    displayName: string;
    username: string;
    bio: string;
    location: string;
    website: string;
    avatarUrl: string;
    coverUrl: string;
    interests: string[];
    isPrivate: boolean;
    profileCompleted: boolean;
  },
  privateUpdates?: {
    dob: string;
    showDob: boolean;
    allowMessagesFrom: 'everyone' | 'following';
  }
): Promise<void> {
  const newUsername = normalizeUsername(updates.username);
  if (!isValidUsername(newUsername)) {
    throw new Error('Username must be 3–30 lowercase letters, numbers, or underscores.');
  }
  const displayName = updates.displayName.trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX);
  if (!displayName) {
    throw new Error('Display name cannot be empty.');
  }

  const uid = currentProfile.uid;
  const userRef = doc(db, 'users', uid);

  try {
    await runTransaction(db, async (tx) => {
      if (newUsername !== currentProfile.username) {
        const newUsernameRef = doc(db, 'usernames', newUsername);
        const newSnap = await tx.get(newUsernameRef);
        if (newSnap.exists() && newSnap.data().uid !== uid) {
          throw new Error('That username is already taken.');
        }
        const oldUsernameRef = doc(db, 'usernames', currentProfile.username);
        tx.set(newUsernameRef, {
          uid,
          username: newUsername,
          createdAt: serverTimestamp(),
        });
        tx.delete(oldUsernameRef);
      }

      tx.update(userRef, {
        username: newUsername,
        displayName,
        bio: updates.bio.trim().slice(0, VALIDATION_LIMITS.BIO_MAX),
        location: updates.location.trim().slice(0, VALIDATION_LIMITS.LOCATION_MAX),
        website: sanitizeWebsiteUrl(updates.website),
        avatarUrl: sanitizeMediaUrl(updates.avatarUrl),
        coverUrl: sanitizeMediaUrl(updates.coverUrl),
        interests: updates.interests
          .map((i) => i.trim().slice(0, VALIDATION_LIMITS.INTEREST_LEN_MAX))
          .filter(Boolean)
          .slice(0, VALIDATION_LIMITS.INTERESTS_MAX),
        isPrivate: updates.isPrivate,
        profileCompleted: updates.profileCompleted,
        updatedAt: serverTimestamp(),
      });

      if (privateUpdates) {
        const privateRef = doc(db, 'users', uid, 'private', 'info');
        tx.update(privateRef, {
          dob: privateUpdates.dob.trim().slice(0, 20),
          showDob: privateUpdates.showDob,
          allowMessagesFrom: privateUpdates.allowMessagesFrom,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('already taken')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updatePrivatePreferences(
  uid: string,
  prefs: { allowMessagesFrom: 'everyone' | 'following'; showDob: boolean; dob: string },
  isPrivateAccount: boolean
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'private', 'info'), {
      allowMessagesFrom: prefs.allowMessagesFrom,
      showDob: prefs.showDob,
      dob: prefs.dob.trim().slice(0, 20),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid), {
      isPrivate: isPrivateAccount,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

async function createNotification(params: {
  recipientId: string;
  actor: UserPublic;
  type: NotificationType;
  targetId: string;
  targetPreview: string;
}): Promise<void> {
  if (!params.recipientId || params.recipientId === params.actor.uid) return;
  const notifRef = doc(collection(db, 'notifications'));
  try {
    await setDoc(notifRef, {
      id: notifRef.id,
      recipientId: params.recipientId,
      actorId: params.actor.uid,
      actorName: params.actor.displayName,
      actorUsername: params.actor.username,
      actorAvatar: sanitizeMediaUrl(params.actor.avatarUrl),
      type: params.type,
      targetId: params.targetId.slice(0, 260),
      targetPreview: params.targetPreview.slice(0, 160),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notifRef.id}`);
  }
}

export async function createPost(params: {
  author: UserPublic;
  content: string;
  mediaUrl?: string;
  mediaType?: 'none' | 'image' | 'video';
  community?: Community | null;
  visibility?: 'public' | 'followers' | 'community';
}): Promise<string> {
  const cleanContent = params.content.trim().slice(0, VALIDATION_LIMITS.POST_CONTENT_MAX);
  const cleanMediaUrl = sanitizeMediaUrl(params.mediaUrl || '');
  const cleanMediaType = cleanMediaUrl ? params.mediaType || 'image' : 'none';

  if (!cleanContent && !cleanMediaUrl) {
    throw new Error('Write a thought or message before posting.');
  }

  const hashtags = extractHashtags(cleanContent);
  const postRef = doc(collection(db, 'posts'));
  const visibility = params.community
    ? 'community'
    : params.visibility || (params.author.isPrivate ? 'followers' : 'public');

  try {
    const batch = writeBatch(db);
    batch.set(postRef, {
      id: postRef.id,
      authorId: params.author.uid,
      authorUsername: params.author.username,
      authorName: params.author.displayName,
      authorAvatar: sanitizeMediaUrl(params.author.avatarUrl),
      content: cleanContent,
      mediaUrl: cleanMediaUrl,
      mediaType: cleanMediaType,
      hashtags,
      communityId: params.community ? params.community.id : '',
      communityName: params.community ? params.community.name.slice(0, 80) : '',
      likesCount: 0,
      commentsCount: 0,
      visibility,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', params.author.uid), {
      postsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    if (params.community) {
      batch.update(doc(db, 'communities', params.community.id), {
        postsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    // Trigger real mention notifications for mentioned usernames
    const mentions = extractMentions(cleanContent).slice(0, 3);
    for (const handle of mentions) {
      const uSnap = await getDoc(doc(db, 'usernames', handle));
      if (uSnap.exists()) {
        const mentionedUid = uSnap.data().uid as string;
        await createNotification({
          recipientId: mentionedUid,
          actor: params.author,
          type: 'mention',
          targetId: postRef.id,
          targetPreview: cleanContent || 'Mentioned you in a post',
        });
      }
    }

    trackEvent('post_created', {
      visibility,
      media_type: cleanMediaType,
      has_community: Boolean(params.community),
    });

    return postRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${postRef.id}`);
  }
}

export async function editPost(
  postId: string,
  updates: { content: string; mediaUrl: string; mediaType: 'none' | 'image' | 'video' }
): Promise<void> {
  const cleanContent = updates.content.trim().slice(0, VALIDATION_LIMITS.POST_CONTENT_MAX);
  const cleanMediaUrl = sanitizeMediaUrl(updates.mediaUrl);
  const cleanMediaType = cleanMediaUrl ? updates.mediaType : 'none';
  if (!cleanContent && !cleanMediaUrl) {
    throw new Error('Post cannot be empty.');
  }
  try {
    await updateDoc(doc(db, 'posts', postId), {
      content: cleanContent,
      mediaUrl: cleanMediaUrl,
      mediaType: cleanMediaType,
      hashtags: extractHashtags(cleanContent),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function deletePost(post: Post): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== post.authorId) {
    throw new Error('You can only delete your own posts.');
  }
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'posts', post.id));
    batch.update(doc(db, 'users', uid), {
      postsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    if (post.communityId) {
      batch.update(doc(db, 'communities', post.communityId), {
        postsCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${post.id}`);
  }
}

export async function toggleLikePost(
  post: Post,
  actor: UserPublic,
  currentlyLiked: boolean
): Promise<void> {
  const likeRef = doc(db, 'posts', post.id, 'likes', actor.uid);
  const postRef = doc(db, 'posts', post.id);
  try {
    const batch = writeBatch(db);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(postRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        userId: actor.uid,
        postId: post.id,
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    if (!currentlyLiked) {
      trackEvent('post_liked');
    }

    if (!currentlyLiked && post.authorId !== actor.uid) {
      await createNotification({
        recipientId: post.authorId,
        actor,
        type: 'like',
        targetId: post.id,
        targetPreview: post.content || 'Liked your post',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${post.id}/likes/${actor.uid}`);
  }
}

export async function addComment(params: {
  post: Post;
  actor: UserPublic;
  content: string;
  parentCommentId?: string;
  replyToAuthorId?: string;
}): Promise<void> {
  const cleanContent = params.content.trim().slice(0, VALIDATION_LIMITS.COMMENT_CONTENT_MAX);
  if (!cleanContent) {
    throw new Error('Comment cannot be empty.');
  }
  const commentRef = doc(collection(db, 'posts', params.post.id, 'comments'));
  const postRef = doc(db, 'posts', params.post.id);

  try {
    const batch = writeBatch(db);
    batch.set(commentRef, {
      id: commentRef.id,
      postId: params.post.id,
      authorId: params.actor.uid,
      authorUsername: params.actor.username,
      authorName: params.actor.displayName,
      authorAvatar: sanitizeMediaUrl(params.actor.avatarUrl),
      content: cleanContent,
      parentCommentId: params.parentCommentId || '',
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    trackEvent('comment_added', { is_reply: Boolean(params.parentCommentId) });

    if (params.parentCommentId && params.replyToAuthorId) {
      await createNotification({
        recipientId: params.replyToAuthorId,
        actor: params.actor,
        type: 'reply',
        targetId: params.post.id,
        targetPreview: cleanContent,
      });
    } else {
      await createNotification({
        recipientId: params.post.authorId,
        actor: params.actor,
        type: 'comment',
        targetId: params.post.id,
        targetPreview: cleanContent,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${params.post.id}/comments/${commentRef.id}`);
  }
}

export async function deleteComment(postId: string, commentId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'posts', postId, 'comments', commentId));
    batch.update(doc(db, 'posts', postId), {
      commentsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${postId}/comments/${commentId}`);
  }
}

export async function toggleBookmark(
  uid: string,
  postId: string,
  currentlyBookmarked: boolean
): Promise<void> {
  const ref = doc(db, 'users', uid, 'bookmarks', postId);
  try {
    if (currentlyBookmarked) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        userId: uid,
        postId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/bookmarks/${postId}`);
  }
}

export async function followUser(actor: UserPublic, targetUid: string): Promise<void> {
  if (actor.uid === targetUid) {
    throw new Error('You cannot follow yourself.');
  }
  const followId = `${actor.uid}_${targetUid}`;
  const followRef = doc(db, 'follows', followId);
  try {
    const existing = await getDoc(followRef);
    if (existing.exists()) return;

    const batch = writeBatch(db);
    batch.set(followRef, {
      followerId: actor.uid,
      followingId: targetUid,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', actor.uid), {
      followingCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', targetUid), {
      followersCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    trackEvent('follow_user');

    await createNotification({
      recipientId: targetUid,
      actor,
      type: 'follow',
      targetId: actor.uid,
      targetPreview: `${actor.displayName} started following you`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `follows/${followId}`);
  }
}

export async function unfollowUser(actorUid: string, targetUid: string): Promise<void> {
  const followId = `${actorUid}_${targetUid}`;
  const followRef = doc(db, 'follows', followId);
  try {
    const existing = await getDoc(followRef);
    if (!existing.exists()) return;

    const batch = writeBatch(db);
    batch.delete(followRef);
    batch.update(doc(db, 'users', actorUid), {
      followingCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', targetUid), {
      followersCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `follows/${followId}`);
  }
}

export async function blockUser(uid: string, targetUid: string): Promise<void> {
  if (uid === targetUid) return;
  try {
    await setDoc(doc(db, 'users', uid, 'blocks', targetUid), {
      userId: uid,
      targetId: targetUid,
      createdAt: serverTimestamp(),
    });
    // Also clean up outgoing follow if exists
    const followId = `${uid}_${targetUid}`;
    const followSnap = await getDoc(doc(db, 'follows', followId));
    if (followSnap.exists()) {
      await unfollowUser(uid, targetUid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/blocks/${targetUid}`);
  }
}

export async function unblockUser(uid: string, targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'blocks', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/blocks/${targetUid}`);
  }
}

export async function muteUser(uid: string, targetUid: string): Promise<void> {
  if (uid === targetUid) return;
  try {
    await setDoc(doc(db, 'users', uid, 'mutes', targetUid), {
      userId: uid,
      targetId: targetUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/mutes/${targetUid}`);
  }
}

export async function unmuteUser(uid: string, targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'mutes', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/mutes/${targetUid}`);
  }
}

export async function submitReport(params: {
  reporterId: string;
  targetType: 'post' | 'user' | 'community' | 'message';
  targetId: string;
  reason: string;
  details: string;
}): Promise<void> {
  const reportRef = doc(collection(db, 'reports'));
  try {
    await setDoc(reportRef, {
      id: reportRef.id,
      reporterId: params.reporterId,
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 260),
      reason: params.reason.trim().slice(0, VALIDATION_LIMITS.REPORT_REASON_MAX),
      details: params.details.trim().slice(0, VALIDATION_LIMITS.REPORT_DETAILS_MAX),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportRef.id}`);
  }
}

export async function createStory(params: {
  author: UserPublic;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption: string;
}): Promise<void> {
  const cleanUrl = sanitizeMediaUrl(params.mediaUrl);
  if (!cleanUrl) {
    throw new Error('A valid image or video is required for a Story.');
  }
  const storyRef = doc(collection(db, 'stories'));
  const expiresAt = Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
  try {
    await setDoc(storyRef, {
      id: storyRef.id,
      authorId: params.author.uid,
      authorUsername: params.author.username,
      authorName: params.author.displayName,
      authorAvatar: sanitizeMediaUrl(params.author.avatarUrl),
      mediaUrl: cleanUrl,
      mediaType: params.mediaType,
      caption: params.caption.trim().slice(0, VALIDATION_LIMITS.STORY_CAPTION_MAX),
      createdAt: serverTimestamp(),
      expiresAt,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stories/${storyRef.id}`);
  }
}

export async function deleteStory(storyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stories/${storyId}`);
  }
}

export async function createCommunity(params: {
  owner: UserPublic;
  name: string;
  description: string;
  category: string;
  rules: string;
  coverUrl: string;
  isPrivate: boolean;
}): Promise<string> {
  const cleanName = params.name.trim().slice(0, VALIDATION_LIMITS.COMMUNITY_NAME_MAX);
  if (cleanName.length < VALIDATION_LIMITS.COMMUNITY_NAME_MIN) {
    throw new Error('Circle name must be at least 2 characters.');
  }
  const cleanDesc = params.description.trim().slice(0, VALIDATION_LIMITS.COMMUNITY_DESC_MAX);
  if (!cleanDesc) {
    throw new Error('Description is required.');
  }

  const commRef = doc(collection(db, 'communities'));
  const memberRef = doc(db, 'communities', commRef.id, 'members', params.owner.uid);

  try {
    const batch = writeBatch(db);
    batch.set(commRef, {
      id: commRef.id,
      name: cleanName,
      slug: toSlug(cleanName),
      description: cleanDesc,
      coverUrl: sanitizeMediaUrl(params.coverUrl),
      category: params.category.trim().slice(0, 40) || 'General',
      rules: params.rules.trim().slice(0, VALIDATION_LIMITS.COMMUNITY_RULES_MAX),
      ownerId: params.owner.uid,
      isPrivate: params.isPrivate,
      membersCount: 1,
      postsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      userId: params.owner.uid,
      communityId: commRef.id,
      role: 'owner',
      status: 'active',
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return commRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `communities/${commRef.id}`);
  }
}

export async function joinOrRequestCommunity(
  community: Community,
  actor: UserPublic
): Promise<'active' | 'pending'> {
  const memberRef = doc(db, 'communities', community.id, 'members', actor.uid);
  const status: 'active' | 'pending' = community.isPrivate ? 'pending' : 'active';
  try {
    const batch = writeBatch(db);
    batch.set(memberRef, {
      userId: actor.uid,
      communityId: community.id,
      role: 'member',
      status,
      joinedAt: serverTimestamp(),
    });
    if (status === 'active') {
      batch.update(doc(db, 'communities', community.id), {
        membersCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    trackEvent('join_group', {
      group_id: community.id,
      membership_status: status,
    });

    if (status === 'pending' && community.ownerId !== actor.uid) {
      await createNotification({
        recipientId: community.ownerId,
        actor,
        type: 'community_request',
        targetId: community.id,
        targetPreview: `Requested to join ${community.name}`,
      });
    }
    return status;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `communities/${community.id}/members/${actor.uid}`);
  }
}

export async function leaveCommunity(community: Community, uid: string, wasActive: boolean): Promise<void> {
  if (community.ownerId === uid) {
    throw new Error('Community owners cannot leave their own Gravity Circle.');
  }
  const memberRef = doc(db, 'communities', community.id, 'members', uid);
  try {
    const batch = writeBatch(db);
    batch.delete(memberRef);
    if (wasActive) {
      batch.update(doc(db, 'communities', community.id), {
        membersCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `communities/${community.id}/members/${uid}`);
  }
}

export async function approveMemberRequest(
  community: Community,
  owner: UserPublic,
  memberUid: string
): Promise<void> {
  const memberRef = doc(db, 'communities', community.id, 'members', memberUid);
  try {
    const batch = writeBatch(db);
    batch.update(memberRef, { status: 'active' });
    batch.update(doc(db, 'communities', community.id), {
      membersCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await createNotification({
      recipientId: memberUid,
      actor: owner,
      type: 'community_invite',
      targetId: community.id,
      targetPreview: `Approved your request to join ${community.name}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `communities/${community.id}/members/${memberUid}`);
  }
}

export async function rejectMemberRequest(communityId: string, memberUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'communities', communityId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `communities/${communityId}/members/${memberUid}`);
  }
}

export function formatMessagePreview(
  messageType: ChatMessageType | undefined,
  text: string,
  mediaName?: string
): string {
  const clean = (text || '').trim();
  switch (messageType) {
    case 'image':
      return clean ? `📷 ${clean}` : '📷 Photo';
    case 'video':
      return clean ? `🎥 ${clean}` : '🎥 Video';
    case 'document':
      return mediaName ? `📄 ${mediaName}` : '📄 Document';
    case 'voice':
      return '🎤 Voice message';
    case 'sticker':
      return '✨ Sticker';
    case 'gif':
      return clean ? `GIF · ${clean}` : 'GIF';
    case 'snap':
      return clean ? `📸 Snap · ${clean}` : '📸 Snap';
    default:
      return clean || 'Message';
  }
}

export async function fetchUserConversations(uid: string, maxResults = 50): Promise<Conversation[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'conversations'),
        where('participantIds', 'array-contains', uid),
        limit(maxResults)
      )
    );
    const list = snap.docs.map((d) => d.data() as Conversation);
    list.sort((a, b) => {
      const ta = a.lastMessageAt
        ? a.lastMessageAt.toMillis()
        : a.updatedAt
          ? a.updatedAt.toMillis()
          : Date.now();
      const tb = b.lastMessageAt
        ? b.lastMessageAt.toMillis()
        : b.updatedAt
          ? b.updatedAt.toMillis()
          : Date.now();
      return tb - ta;
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'conversations');
  }
}

export async function getOrCreateConversation(
  currentUser: UserPublic,
  otherUser: UserPublic
): Promise<Conversation> {
  if (currentUser.uid === otherUser.uid) {
    throw new Error('Cannot start a conversation with yourself.');
  }
  const participantIds = [currentUser.uid, otherUser.uid].sort();
  const convId = participantIds.join('_');
  const convRef = doc(db, 'conversations', convId);

  try {
    const existing = await getDoc(convRef);
    if (existing.exists()) {
      return existing.data() as Conversation;
    }

    const now = serverTimestamp();
    const participantMeta = {
      [currentUser.uid]: {
        displayName: currentUser.displayName,
        username: currentUser.username,
        avatarUrl: sanitizeMediaUrl(currentUser.avatarUrl),
      },
      [otherUser.uid]: {
        displayName: otherUser.displayName,
        username: otherUser.username,
        avatarUrl: sanitizeMediaUrl(otherUser.avatarUrl),
      },
    };
    const unreadCounts = {
      [currentUser.uid]: 0,
      [otherUser.uid]: 0,
    };

    await setDoc(convRef, {
      id: convId,
      type: 'direct',
      participantIds,
      participantMeta,
      lastMessageText: '',
      lastMessageAt: now,
      lastSenderId: '',
      unreadCounts,
      createdAt: now,
      updatedAt: now,
    });

    const created = await getDoc(convRef).catch(() => null);
    if (created && created.exists()) {
      return created.data() as Conversation;
    }

    const clientNow = Timestamp.now();
    return {
      id: convId,
      type: 'direct',
      participantIds,
      participantMeta,
      lastMessageText: '',
      lastMessageAt: clientNow,
      lastSenderId: '',
      unreadCounts,
      createdAt: clientNow,
      updatedAt: clientNow,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (msg.includes('permission') || msg.includes('insufficient')) {
      throw new Error(
        'Cannot message this user right now. They may restrict messages to people they follow, or one of you has blocked the other.'
      );
    }
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function createGroupConversation(params: {
  creator: UserPublic;
  name: string;
  description?: string;
  avatarUrl?: string;
  memberUsers: UserPublic[];
}): Promise<Conversation> {
  const cleanName = params.name.trim().slice(0, VALIDATION_LIMITS.GROUP_NAME_MAX);
  if (cleanName.length < VALIDATION_LIMITS.GROUP_NAME_MIN) {
    throw new Error('Group name must be at least 2 characters.');
  }

  const dedupedMembers = new Map<string, UserPublic>();
  dedupedMembers.set(params.creator.uid, params.creator);
  for (const m of params.memberUsers) {
    if (m.uid && !dedupedMembers.has(m.uid)) {
      dedupedMembers.set(m.uid, m);
    }
  }
  const participantIds = Array.from(dedupedMembers.keys()).slice(0, VALIDATION_LIMITS.GROUP_MEMBERS_MAX);
  if (participantIds.length < 2) {
    throw new Error('Select at least 1 other person to create a group.');
  }

  const participantMeta: Record<string, ConversationParticipantMeta> = {};
  const unreadCounts: Record<string, number> = {};
  for (const uid of participantIds) {
    const u = dedupedMembers.get(uid)!;
    participantMeta[uid] = {
      displayName: u.displayName,
      username: u.username,
      avatarUrl: sanitizeMediaUrl(u.avatarUrl),
    };
    unreadCounts[uid] = 0;
  }

  const autoKey = doc(collection(db, 'conversations')).id;
  const groupId = `grp_${autoKey}`;
  const convRef = doc(db, 'conversations', groupId);
  const cleanDesc = (params.description || '').trim().slice(0, VALIDATION_LIMITS.GROUP_DESC_MAX);
  const cleanAvatar = sanitizeMediaUrl(params.avatarUrl || '');
  const now = serverTimestamp();

  try {
    await setDoc(convRef, {
      id: groupId,
      type: 'group',
      participantIds,
      participantMeta,
      lastMessageText: `${params.creator.displayName} created "${cleanName}"`,
      lastMessageAt: now,
      lastSenderId: params.creator.uid,
      unreadCounts,
      groupName: cleanName,
      groupAvatarUrl: cleanAvatar,
      groupDescription: cleanDesc,
      createdBy: params.creator.uid,
      adminIds: [params.creator.uid],
      onlyAdminsCanEditInfo: false,
      onlyAdminsCanMessage: false,
      createdAt: now,
      updatedAt: now,
    });

    trackEvent('group_chat_created', { member_count: participantIds.length });

    const recipients = participantIds.filter((id) => id !== params.creator.uid).slice(0, 15);
    await Promise.allSettled(
      recipients.map((rid) =>
        createNotification({
          recipientId: rid,
          actor: params.creator,
          type: 'message',
          targetId: groupId,
          targetPreview: `Added you to group "${cleanName}"`,
        })
      )
    );

    const created = await getDoc(convRef).catch(() => null);
    if (created && created.exists()) {
      return created.data() as Conversation;
    }
    const clientNow = Timestamp.now();
    return {
      id: groupId,
      type: 'group',
      participantIds,
      participantMeta,
      lastMessageText: `${params.creator.displayName} created "${cleanName}"`,
      lastMessageAt: clientNow,
      lastSenderId: params.creator.uid,
      unreadCounts,
      groupName: cleanName,
      groupAvatarUrl: cleanAvatar,
      groupDescription: cleanDesc,
      createdBy: params.creator.uid,
      adminIds: [params.creator.uid],
      onlyAdminsCanEditInfo: false,
      onlyAdminsCanMessage: false,
      createdAt: clientNow,
      updatedAt: clientNow,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${groupId}`);
  }
}

export async function updateGroupInfo(
  conversationId: string,
  updates: {
    groupName?: string;
    groupAvatarUrl?: string;
    groupDescription?: string;
    onlyAdminsCanEditInfo?: boolean;
    onlyAdminsCanMessage?: boolean;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.groupName !== undefined) {
    const clean = updates.groupName.trim().slice(0, VALIDATION_LIMITS.GROUP_NAME_MAX);
    if (clean.length < VALIDATION_LIMITS.GROUP_NAME_MIN) {
      throw new Error('Group name must be at least 2 characters.');
    }
    payload.groupName = clean;
  }
  if (updates.groupAvatarUrl !== undefined) {
    payload.groupAvatarUrl = sanitizeMediaUrl(updates.groupAvatarUrl);
  }
  if (updates.groupDescription !== undefined) {
    payload.groupDescription = updates.groupDescription.trim().slice(0, VALIDATION_LIMITS.GROUP_DESC_MAX);
  }
  if (updates.onlyAdminsCanEditInfo !== undefined) {
    payload.onlyAdminsCanEditInfo = Boolean(updates.onlyAdminsCanEditInfo);
  }
  if (updates.onlyAdminsCanMessage !== undefined) {
    payload.onlyAdminsCanMessage = Boolean(updates.onlyAdminsCanMessage);
  }
  try {
    await updateDoc(doc(db, 'conversations', conversationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function addGroupMembers(
  conversation: Conversation,
  newUsers: UserPublic[]
): Promise<void> {
  const existingSet = new Set(conversation.participantIds);
  const toAdd = newUsers.filter((u) => u.uid && !existingSet.has(u.uid));
  if (toAdd.length === 0) return;
  if (conversation.participantIds.length + toAdd.length > VALIDATION_LIMITS.GROUP_MEMBERS_MAX) {
    throw new Error(`Groups can have at most ${VALIDATION_LIMITS.GROUP_MEMBERS_MAX} members.`);
  }
  const nextIds = [...conversation.participantIds, ...toAdd.map((u) => u.uid)];
  const nextMeta = { ...conversation.participantMeta };
  const nextUnread = { ...conversation.unreadCounts };
  for (const u of toAdd) {
    nextMeta[u.uid] = {
      displayName: u.displayName,
      username: u.username,
      avatarUrl: sanitizeMediaUrl(u.avatarUrl),
    };
    nextUnread[u.uid] = 0;
  }
  try {
    await updateDoc(doc(db, 'conversations', conversation.id), {
      participantIds: nextIds,
      participantMeta: nextMeta,
      unreadCounts: nextUnread,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversation.id}`);
  }
}

export async function removeGroupMember(
  conversation: Conversation,
  targetUid: string
): Promise<void> {
  if (!conversation.participantIds.includes(targetUid)) return;
  const nextIds = conversation.participantIds.filter((id) => id !== targetUid);
  const currentAdmins = conversation.adminIds || [];
  let nextAdmins = currentAdmins.filter((id) => id !== targetUid);
  if (nextAdmins.length === 0 && nextIds.length > 0) {
    nextAdmins = [nextIds[0]];
  }
  const nextMeta = { ...conversation.participantMeta };
  delete nextMeta[targetUid];
  const nextUnread = { ...conversation.unreadCounts };
  delete nextUnread[targetUid];
  try {
    await updateDoc(doc(db, 'conversations', conversation.id), {
      participantIds: nextIds,
      adminIds: nextAdmins,
      participantMeta: nextMeta,
      unreadCounts: nextUnread,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversation.id}`);
  }
}

export async function toggleGroupAdmin(
  conversation: Conversation,
  targetUid: string,
  makeAdmin: boolean
): Promise<void> {
  if (!conversation.participantIds.includes(targetUid)) return;
  const current = conversation.adminIds || [];
  let nextAdmins: string[];
  if (makeAdmin) {
    nextAdmins = Array.from(new Set([...current, targetUid]));
  } else {
    nextAdmins = current.filter((id) => id !== targetUid);
    if (nextAdmins.length === 0) {
      throw new Error('A group must keep at least one admin.');
    }
  }
  try {
    await updateDoc(doc(db, 'conversations', conversation.id), {
      adminIds: nextAdmins,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversation.id}`);
  }
}

export async function leaveGroupConversation(
  conversation: Conversation,
  uid: string
): Promise<void> {
  const nextIds = conversation.participantIds.filter((id) => id !== uid);
  const currentAdmins = conversation.adminIds || [];
  let nextAdmins = currentAdmins.filter((id) => id !== uid);
  if (nextAdmins.length === 0 && nextIds.length > 0) {
    nextAdmins = [nextIds[0]];
  }
  const nextMeta = { ...conversation.participantMeta };
  delete nextMeta[uid];
  const nextUnread = { ...conversation.unreadCounts };
  delete nextUnread[uid];

  try {
    await updateDoc(doc(db, 'conversations', conversation.id), {
      participantIds: nextIds,
      adminIds: nextAdmins,
      participantMeta: nextMeta,
      unreadCounts: nextUnread,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversation.id}`);
  }
}

export async function sendMessage(params: {
  conversation: Conversation;
  sender: UserPublic;
  text: string;
  messageType?: ChatMessageType;
  mediaUrl?: string;
  mediaName?: string;
  mediaMimeType?: string;
  mediaSize?: number;
  mediaDurationSec?: number;
  stickerId?: string;
  gifId?: string;
  isForwarded?: boolean;
  forwardedFromName?: string;
  replyTo?: {
    id: string;
    text: string;
    senderName: string;
  } | null;
}): Promise<string> {
  const messageType: ChatMessageType = params.messageType || 'text';
  const cleanText = params.text.trim().slice(0, VALIDATION_LIMITS.MESSAGE_TEXT_MAX);
  const cleanMediaUrl = sanitizeMediaUrl(params.mediaUrl || '');

  if (messageType === 'text' && !cleanText) {
    throw new Error('Message cannot be empty.');
  }
  if (
    (messageType === 'image' ||
      messageType === 'video' ||
      messageType === 'document' ||
      messageType === 'voice') &&
    !cleanMediaUrl
  ) {
    throw new Error('Attachment upload did not complete.');
  }
  if (messageType === 'sticker' && !params.stickerId) {
    throw new Error('Select a sticker to send.');
  }
  if (messageType === 'gif' && !params.gifId && !cleanMediaUrl) {
    throw new Error('Select a GIF to send.');
  }

  const recipientIds = params.conversation.participantIds.filter((id) => id !== params.sender.uid);
  if (recipientIds.length === 0 && params.conversation.type !== 'group') {
    throw new Error('Invalid conversation recipient.');
  }

  const msgRef = doc(collection(db, 'conversations', params.conversation.id, 'messages'));
  const convRef = doc(db, 'conversations', params.conversation.id);
  const cleanMediaName = params.mediaName ? params.mediaName.trim().slice(0, 180) : undefined;

  const msgPayload: Record<string, unknown> = {
    id: msgRef.id,
    conversationId: params.conversation.id,
    senderId: params.sender.uid,
    text: cleanText,
    messageType,
    readBy: [params.sender.uid],
    createdAt: serverTimestamp(),
  };

  if (cleanMediaUrl) msgPayload.mediaUrl = cleanMediaUrl;
  if (cleanMediaName) msgPayload.mediaName = cleanMediaName;
  if (params.mediaMimeType) msgPayload.mediaMimeType = params.mediaMimeType.slice(0, 120);
  if (typeof params.mediaSize === 'number' && params.mediaSize >= 0) {
    msgPayload.mediaSize = Math.round(params.mediaSize);
  }
  if (typeof params.mediaDurationSec === 'number' && params.mediaDurationSec >= 0) {
    msgPayload.mediaDurationSec = Math.round(params.mediaDurationSec);
  }
  if (params.stickerId) msgPayload.stickerId = params.stickerId.slice(0, 80);
  if (params.gifId) msgPayload.gifId = params.gifId.slice(0, 80);
  if (params.isForwarded) {
    msgPayload.isForwarded = true;
    if (params.forwardedFromName) {
      msgPayload.forwardedFromName = params.forwardedFromName.trim().slice(0, 60);
    }
  }

  if (params.replyTo && params.replyTo.id) {
    msgPayload.replyToId = params.replyTo.id.slice(0, 128);
    msgPayload.replyToText = (params.replyTo.text || '').trim().slice(0, 300);
    msgPayload.replyToSenderName =
      (params.replyTo.senderName || 'ORBIT Member').trim().slice(0, 60) || 'ORBIT Member';
  }

  const previewText = formatMessagePreview(messageType, cleanText, cleanMediaName).slice(0, 500);
  const convUpdate: Record<string, unknown> = {
    lastMessageText: previewText,
    lastMessageAt: serverTimestamp(),
    lastSenderId: params.sender.uid,
    [`unreadCounts.${params.sender.uid}`]: 0,
    [`participantMeta.${params.sender.uid}`]: {
      displayName: params.sender.displayName,
      username: params.sender.username,
      avatarUrl: sanitizeMediaUrl(params.sender.avatarUrl),
    },
    updatedAt: serverTimestamp(),
  };
  for (const rid of recipientIds) {
    convUpdate[`unreadCounts.${rid}`] = increment(1);
  }

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, msgPayload);
    batch.update(convRef, convUpdate);
    await batch.commit();

    trackEvent('message_sent', {
      message_type: messageType,
      is_group: params.conversation.type === 'group',
      is_reply: Boolean(params.replyTo?.id),
    });

    const isGroup = params.conversation.type === 'group';
    const notifPreview = isGroup && params.conversation.groupName
      ? `${params.conversation.groupName}: ${previewText}`.slice(0, 140)
      : previewText.slice(0, 120);

    await Promise.allSettled(
      recipientIds.slice(0, 15).map((rid) =>
        createNotification({
          recipientId: rid,
          actor: params.sender,
          type: 'message',
          targetId: params.conversation.id,
          targetPreview: notifPreview,
        })
      )
    );

    return msgRef.id;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (msg.includes('permission') || msg.includes('insufficient')) {
      throw new Error(
        params.conversation.type === 'group'
          ? 'Only group admins can send messages right now.'
          : 'Unable to send message. One of you may have blocked the other.'
      );
    }
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `conversations/${params.conversation.id}/messages/${msgRef.id}`
    );
  }
}

export async function editMessage(
  conversationId: string,
  messageId: string,
  newText: string,
  isLastMessage = false
): Promise<void> {
  const cleanText = newText.trim().slice(0, VALIDATION_LIMITS.MESSAGE_TEXT_MAX);
  if (!cleanText) {
    throw new Error('Message cannot be empty.');
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'conversations', conversationId, 'messages', messageId), {
      text: cleanText,
      editedAt: serverTimestamp(),
    });
    if (isLastMessage) {
      batch.update(doc(db, 'conversations', conversationId), {
        lastMessageText: cleanText.slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `conversations/${conversationId}/messages/${messageId}`
    );
  }
}

export async function toggleMessageReaction(
  conversationId: string,
  messageId: string,
  emoji: string,
  uid: string,
  currentReactions: Record<string, string[]> = {}
): Promise<void> {
  const nextReactions: Record<string, string[]> = {};
  for (const [key, users] of Object.entries(currentReactions)) {
    if (Array.isArray(users) && users.length > 0) {
      nextReactions[key] = [...users];
    }
  }
  const existingUsers = nextReactions[emoji] || [];
  if (existingUsers.includes(uid)) {
    const filtered = existingUsers.filter((id) => id !== uid);
    if (filtered.length > 0) {
      nextReactions[emoji] = filtered;
    } else {
      delete nextReactions[emoji];
    }
  } else {
    if (!nextReactions[emoji] && Object.keys(nextReactions).length >= 30) {
      throw new Error('Maximum reactions reached on this message.');
    }
    nextReactions[emoji] = Array.from(new Set([...existingUsers, uid])).slice(0, 50);
  }
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      reactions: nextReactions,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `conversations/${conversationId}/messages/${messageId}`
    );
  }
}

export async function forwardMessage(params: {
  sourceMessage: Message;
  targetConversation: Conversation;
  sender: UserPublic;
  forwardedFromName?: string;
}): Promise<string> {
  const msg = params.sourceMessage;
  let copiedMediaUrl = msg.mediaUrl;
  if (copiedMediaUrl && copiedMediaUrl.startsWith('/api/chat-media/')) {
    copiedMediaUrl = await copyChatMediaForForward(copiedMediaUrl, params.targetConversation.id);
  }
  return sendMessage({
    conversation: params.targetConversation,
    sender: params.sender,
    text: msg.text || '',
    messageType: msg.messageType || 'text',
    mediaUrl: copiedMediaUrl,
    mediaName: msg.mediaName,
    mediaMimeType: msg.mediaMimeType,
    mediaSize: msg.mediaSize,
    mediaDurationSec: msg.mediaDurationSec,
    stickerId: msg.stickerId,
    gifId: msg.gifId,
    isForwarded: true,
    forwardedFromName: params.forwardedFromName || msg.forwardedFromName || undefined,
  });
}

export async function sendSnapToRecipients(params: {
  sender: UserPublic;
  recipients: UserPublic[];
  mediaBlob: Blob;
  mediaKind: 'image' | 'video';
  filterId: string;
  caption?: string;
  viewMode: SnapViewMode;
  durationSec?: number;
  onProgress?: (percent: number) => void;
}): Promise<{
  delivered: Array<{ user: UserPublic; conversation: Conversation }>;
  failed: Array<{ user: UserPublic; reason: string }>;
}> {
  if (params.recipients.length === 0) {
    throw new Error('Select at least one person to send this snap to.');
  }

  const cleanCaption = (params.caption || '').trim().slice(0, VALIDATION_LIMITS.MESSAGE_TEXT_MAX);
  const ext =
    params.mediaKind === 'video'
      ? params.mediaBlob.type.includes('mp4')
        ? 'mp4'
        : 'webm'
      : 'jpg';
  const fileName = `orbit-snap-${Date.now()}.${ext}`;
  const fileObj = new File([params.mediaBlob], fileName, {
    type: params.mediaBlob.type || (params.mediaKind === 'video' ? 'video/webm' : 'image/jpeg'),
  });

  // 1. Resolve/create private 1-to-1 conversation per recipient (NEVER creates a group chat)
  const convResults = await Promise.allSettled(
    params.recipients.map(async (recipient) => {
      const conv = await getOrCreateConversation(params.sender, recipient);
      return { recipient, conv };
    })
  );

  const readyRecipients: Array<{ recipient: UserPublic; conv: Conversation }> = [];
  const failed: Array<{ user: UserPublic; reason: string }> = [];

  convResults.forEach((res, idx) => {
    const user = params.recipients[idx];
    if (res.status === 'fulfilled') {
      readyRecipients.push(res.value);
    } else {
      const msg =
        res.reason instanceof Error
          ? res.reason.message
          : 'Recipient cannot receive direct messages right now.';
      failed.push({ user, reason: msg });
    }
  });

  if (readyRecipients.length === 0) {
    return { delivered: [], failed };
  }

  // 2. Upload captured media once to the first eligible recipient's DM folder
  const primary = readyRecipients[0];
  params.onProgress?.(5);
  const uploadResult = await uploadOrbitChatMedia({
    file: fileObj,
    conversationId: primary.conv.id,
    explicitCategory: params.mediaKind,
    onProgress: (pct) => {
      // Scale upload progress into 5..80 range when sending to multiple people
      const scaled =
        readyRecipients.length > 1 ? Math.round(5 + pct * 0.75) : pct;
      params.onProgress?.(scaled);
    },
  });

  const expiresAt =
    params.viewMode === 'timed_24h'
      ? Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000))
      : null;
  const durationSec = Math.min(
    60,
    Math.max(1, Math.round(params.durationSec || (params.mediaKind === 'video' ? 15 : 10)))
  );

  // 3. Deliver individually to each recipient's private 1-to-1 conversation
  const delivered: Array<{ user: UserPublic; conversation: Conversation }> = [];
  const previewText =
    params.mediaKind === 'video'
      ? cleanCaption
        ? `🎥 Video Snap · ${cleanCaption}`
        : '🎥 Video Snap'
      : cleanCaption
        ? `📸 Snap · ${cleanCaption}`
        : '📸 Snap';

  const deliverOne = async (
    target: { recipient: UserPublic; conv: Conversation },
    index: number
  ) => {
    const mediaUrl =
      index === 0
        ? uploadResult.url
        : await copyChatMediaForForward(uploadResult.url, target.conv.id);

    const msgRef = doc(collection(db, 'conversations', target.conv.id, 'messages'));
    const convRef = doc(db, 'conversations', target.conv.id);

    const msgPayload: Record<string, unknown> = {
      id: msgRef.id,
      conversationId: target.conv.id,
      senderId: params.sender.uid,
      text: cleanCaption,
      messageType: 'snap',
      mediaUrl,
      mediaName: uploadResult.fileName.slice(0, 180),
      mediaMimeType: uploadResult.mimeType.slice(0, 120),
      mediaSize: Math.round(uploadResult.size),
      snapMediaKind: params.mediaKind,
      snapFilter: params.filterId.slice(0, 30),
      snapViewMode: params.viewMode,
      snapDurationSec: durationSec,
      snapOpenedBy: [],
      snapExpired: false,
      snapScreenshotBy: [],
      readBy: [params.sender.uid],
      createdAt: serverTimestamp(),
    };
    if (expiresAt) {
      msgPayload.snapExpiresAt = expiresAt;
    }

    const convUpdate: Record<string, unknown> = {
      lastMessageText: previewText.slice(0, 500),
      lastMessageAt: serverTimestamp(),
      lastSenderId: params.sender.uid,
      [`unreadCounts.${params.sender.uid}`]: 0,
      [`unreadCounts.${target.recipient.uid}`]: increment(1),
      [`participantMeta.${params.sender.uid}`]: {
        displayName: params.sender.displayName,
        username: params.sender.username,
        avatarUrl: sanitizeMediaUrl(params.sender.avatarUrl),
      },
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(msgRef, msgPayload);
    batch.update(convRef, convUpdate);
    await batch.commit();

    await createNotification({
      recipientId: target.recipient.uid,
      actor: params.sender,
      type: 'snap',
      targetId: target.conv.id,
      targetPreview:
        params.mediaKind === 'video' ? 'Sent you a Video Snap' : 'Sent you a Snap',
    }).catch(() => {});
  };

  const deliveryOutcomes = await Promise.allSettled(
    readyRecipients.map((target, idx) => deliverOne(target, idx))
  );

  deliveryOutcomes.forEach((res, idx) => {
    const target = readyRecipients[idx];
    if (res.status === 'fulfilled') {
      delivered.push({ user: target.recipient, conversation: target.conv });
    } else {
      const reason =
        res.reason instanceof Error
          ? res.reason.message
          : 'Could not deliver snap to this conversation.';
      failed.push({ user: target.recipient, reason });
    }
  });

  params.onProgress?.(100);
  trackEvent('snap_sent', {
    media_kind: params.mediaKind,
    filter: params.filterId,
    view_mode: params.viewMode,
    recipient_count: delivered.length,
  });

  return { delivered, failed };
}

export async function markSnapOpened(
  conversationId: string,
  msg: Message,
  viewerUid: string
): Promise<void> {
  const existingOpened = msg.snapOpenedBy || [];
  const nextOpened = Array.from(new Set([...existingOpened, viewerUid])).slice(0, 50);
  const nextRead = Array.from(new Set([...(msg.readBy || []), viewerUid])).slice(0, 50);

  const updates: Record<string, unknown> = {
    snapOpenedBy: nextOpened,
    readBy: nextRead,
  };
  if (!msg.snapOpenedAt) {
    updates.snapOpenedAt = serverTimestamp();
  }

  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', msg.id), updates);
  } catch {
    // Non-fatal if expired or deleted concurrently
  }
}

export async function expireSnapMessage(
  conversationId: string,
  msg: Message
): Promise<void> {
  const mediaToDelete = msg.mediaUrl || '';
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', msg.id), {
      snapExpired: true,
      mediaUrl: '',
    });
  } catch {
    // Non-fatal if already deleted
  }
  if (mediaToDelete) {
    await deleteAuthorizedChatMedia(mediaToDelete);
  }
}

export async function reportSnapScreenshot(
  conversationId: string,
  msg: Message,
  actor: UserPublic
): Promise<void> {
  const existing = msg.snapScreenshotBy || [];
  if (existing.includes(actor.uid)) return;
  const nextList = Array.from(new Set([...existing, actor.uid])).slice(0, 50);
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', msg.id), {
      snapScreenshotBy: nextList,
    });
    if (msg.senderId !== actor.uid) {
      await createNotification({
        recipientId: msg.senderId,
        actor,
        type: 'snap_screenshot',
        targetId: conversationId,
        targetPreview: `${actor.displayName} took a screenshot of your Snap!`,
      });
    }
  } catch {
    // Non-fatal notification update
  }
}

export async function pinMessage(
  conversationId: string,
  msg: Message,
  pinnedByUid: string
): Promise<void> {
  const preview = formatMessagePreview(msg.messageType, msg.text, msg.mediaName).slice(0, 300);
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      pinnedMessageId: msg.id,
      pinnedMessagePreview: preview,
      pinnedBy: pinnedByUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function unpinMessage(conversationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      pinnedMessageId: '',
      pinnedMessagePreview: '',
      pinnedBy: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function setTypingStatus(
  conversationId: string,
  actor: UserPublic,
  isTyping: boolean
): Promise<void> {
  try {
    await setDoc(doc(db, 'conversations', conversationId, 'typing', actor.uid), {
      userId: actor.uid,
      displayName: actor.displayName.slice(0, 60) || actor.username,
      isTyping,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ephemeral typing writes should not disrupt chat UX
  }
}

export async function updateUserPresence(uid: string, online: boolean): Promise<void> {
  try {
    await setDoc(doc(db, 'presence', uid), {
      uid,
      online,
      lastSeenAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal presence update
  }
}

export async function markConversationRead(conversation: Conversation, uid: string): Promise<void> {
  if ((conversation.unreadCounts?.[uid] || 0) === 0) return;
  try {
    await updateDoc(doc(db, 'conversations', conversation.id), {
      [`unreadCounts.${uid}`]: 0,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if conversation was just created or updated concurrently
  }
}

export async function markMessageRead(
  conversationId: string,
  messageId: string,
  currentReadBy: string[],
  uid: string
): Promise<void> {
  if (currentReadBy.includes(uid)) return;
  const nextReadBy = Array.from(new Set([...currentReadBy, uid])).slice(0, 50);
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      readBy: nextReadBy,
    });
  } catch {
    // Non-fatal if message was deleted concurrently
  }
}

export async function deleteMessage(
  conversationId: string,
  messageId: string,
  replacementLastMessage?: {
    text: string;
    senderId: string;
    createdAt: Timestamp | null;
    messageType?: ChatMessageType;
    mediaName?: string;
  } | null
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'conversations', conversationId, 'messages', messageId));
    if (replacementLastMessage !== undefined) {
      batch.update(doc(db, 'conversations', conversationId), {
        lastMessageText: replacementLastMessage
          ? formatMessagePreview(
              replacementLastMessage.messageType,
              replacementLastMessage.text,
              replacementLastMessage.mediaName
            ).slice(0, 500)
          : '',
        lastSenderId: replacementLastMessage ? replacementLastMessage.senderId : '',
        ...(replacementLastMessage?.createdAt
          ? { lastMessageAt: replacementLastMessage.createdAt }
          : {}),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `conversations/${conversationId}/messages/${messageId}`
    );
  }
}

export async function markNotificationRead(notificationId: string, read = true): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of notificationIds.slice(0, 100)) {
      batch.update(doc(db, 'notifications', id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function fetchUserFollowersAndFollowing(uid: string): Promise<{
  followers: UserPublic[];
  following: UserPublic[];
}> {
  try {
    const [followersSnap, followingSnap] = await Promise.all([
      getDocs(query(collection(db, 'follows'), where('followingId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'follows'), where('followerId', '==', uid), limit(100))),
    ]);

    const followerIds = followersSnap.docs.map((d) => d.data().followerId as string);
    const followingIds = followingSnap.docs.map((d) => d.data().followingId as string);

    const uniqueIds = Array.from(new Set([...followerIds, ...followingIds]));
    const userMap = new Map<string, UserPublic>();
    await Promise.all(
      uniqueIds.map(async (id) => {
        const u = await getUserPublic(id);
        if (u) userMap.set(id, u);
      })
    );

    return {
      followers: followerIds.map((id) => userMap.get(id)).filter((u): u is UserPublic => Boolean(u)),
      following: followingIds.map((id) => userMap.get(id)).filter((u): u is UserPublic => Boolean(u)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'follows');
  }
}

export async function fetchPostComments(postId: string) {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'posts', postId, 'comments'),
        orderBy('createdAt', 'asc'),
        limit(100)
      )
    );
    return snap.docs.map((d) => d.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `posts/${postId}/comments`);
  }
}
