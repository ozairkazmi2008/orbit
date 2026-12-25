import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  clearPendingReferralCode,
  extractReferralCodeFromLocation,
  generateCandidateReferralCode,
  getCurrentMonthKey,
  getStoredReferralCode,
  getUnlockedRewardKeysForCount,
  isValidReferralCodeFormat,
  normalizeReferralCode,
  REFERRAL_ATTRIBUTION_LOCK_KEY,
  REFERRAL_MILESTONES,
  REFERRAL_VISIT_SESSION_PREFIX,
  saveReferralCodeIfUnset,
} from './referralConfig';
import { resolveApiUrl, sanitizeMediaUrl } from './validation';
import type {
  ReferralChannel,
  ReferralCodeDoc,
  ReferralInviteRecord,
  ReferralRecord,
  ReferralRewardKey,
  ReferralRewardRecord,
  UserPublic,
} from '../types/orbit';

const publicBadgesCache = new Map<string, { rewards: ReferralRewardKey[]; fetchedAt: number }>();
const BADGES_CACHE_TTL_MS = 60_000;

export function captureReferralCodeFromUrl(): string {
  const fromUrl = extractReferralCodeFromLocation();
  if (!fromUrl) return getStoredReferralCode();
  const saved = saveReferralCodeIfUnset(fromUrl);
  void recordReferralVisit(fromUrl);
  return saved;
}

export async function recordReferralVisit(rawCode: string): Promise<void> {
  const code = normalizeReferralCode(rawCode);
  if (!isValidReferralCodeFormat(code)) return;

  const sessionKey = `${REFERRAL_VISIT_SESSION_PREFIX}${code}`;
  try {
    if (window.sessionStorage.getItem(sessionKey)) return;
    window.sessionStorage.setItem(sessionKey, '1');
  } catch {
    // proceed without session deduplication
  }

  // Always record via lightweight rate-limited server endpoint so anonymous clicks count accurately
  try {
    await fetch(resolveApiUrl('/api/referrals/visit'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
  } catch {
    // Non-fatal network error
  }

  // If signed in & verified and not owner, also increment Firestore visitsCount
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.emailVerified) {
    try {
      const codeRef = doc(db, 'referralCodes', code);
      const snap = await getDoc(codeRef);
      if (snap.exists() && snap.data().uid !== currentUser.uid) {
        await updateDoc(codeRef, {
          visitsCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal if visit counter update fails
    }
  }
}

export async function fetchAnonymousVisitCount(rawCode: string): Promise<number> {
  const code = normalizeReferralCode(rawCode);
  if (!isValidReferralCodeFormat(code)) return 0;
  try {
    const resp = await fetch(resolveApiUrl(`/api/referrals/visits/${encodeURIComponent(code)}`));
    if (!resp.ok) return 0;
    const data = (await resp.json()) as { visits?: unknown };
    return typeof data.visits === 'number' && Number.isFinite(data.visits) ? Math.max(0, Math.floor(data.visits)) : 0;
  } catch {
    return 0;
  }
}

export async function lookupReferralCode(rawCode: string): Promise<ReferralCodeDoc | null> {
  const code = normalizeReferralCode(rawCode);
  if (!isValidReferralCodeFormat(code)) return null;
  try {
    const snap = await getDoc(doc(db, 'referralCodes', code));
    return snap.exists() ? (snap.data() as ReferralCodeDoc) : null;
  } catch {
    return null;
  }
}

export async function getReferralCodeForUser(uid: string): Promise<ReferralCodeDoc | null> {
  if (!uid) return null;
  try {
    const q = query(collection(db, 'referralCodes'), where('uid', '==', uid), limit(1));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs[0].data() as ReferralCodeDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'referralCodes');
  }
}

export async function ensureReferralCodeForUser(user: UserPublic): Promise<ReferralCodeDoc> {
  const existing = await getReferralCodeForUser(user.uid);
  const currentMonth = getCurrentMonthKey();

  if (existing) {
    const nextRewards = getUnlockedRewardKeysForCount(existing.verifiedReferrals);
    const rewardsChanged =
      nextRewards.length !== (existing.unlockedRewards?.length || 0) ||
      nextRewards.some((r) => !(existing.unlockedRewards || []).includes(r));
    const monthRotated = existing.monthKey !== currentMonth;
    const profileChanged =
      existing.username !== user.username ||
      existing.displayName !== (user.displayName || user.username).slice(0, 60) ||
      existing.avatarUrl !== sanitizeMediaUrl(user.avatarUrl || '');

    if (rewardsChanged || monthRotated || profileChanged) {
      try {
        const patch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (profileChanged) {
          patch.username = user.username;
          patch.displayName = (user.displayName || user.username).slice(0, 60);
          patch.avatarUrl = sanitizeMediaUrl(user.avatarUrl || '');
        }
        if (monthRotated) {
          patch.monthKey = currentMonth;
          patch.monthlyVerifiedReferrals = 0;
        }
        if (rewardsChanged) {
          patch.unlockedRewards = nextRewards;
        }
        await updateDoc(doc(db, 'referralCodes', existing.code), patch);
        if (rewardsChanged) {
          await logMissingRewardRecords(user.uid, existing.code, nextRewards);
        }
        publicBadgesCache.set(user.uid, { rewards: nextRewards, fetchedAt: Date.now() });
        return {
          ...existing,
          username: user.username,
          displayName: (user.displayName || user.username).slice(0, 60),
          avatarUrl: sanitizeMediaUrl(user.avatarUrl || ''),
          monthKey: monthRotated ? currentMonth : existing.monthKey,
          monthlyVerifiedReferrals: monthRotated ? 0 : existing.monthlyVerifiedReferrals,
          unlockedRewards: nextRewards,
        };
      } catch (err) {
        console.warn('Could not sync referral code metadata:', err);
      }
    } else {
      publicBadgesCache.set(user.uid, {
        rewards: existing.unlockedRewards || [],
        fetchedAt: Date.now(),
      });
    }
    return existing;
  }

  // Generate a unique code with collision check
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = generateCandidateReferralCode(user.username || user.displayName || 'ORB', attempt);
    const codeRef = doc(db, 'referralCodes', candidate);
    try {
      const created = await runTransaction(db, async (tx) => {
        const existingSnap = await tx.get(codeRef);
        if (existingSnap.exists()) {
          return null;
        }
        const now = serverTimestamp();
        const docData = {
          code: candidate,
          uid: user.uid,
          username: user.username,
          displayName: (user.displayName || user.username).slice(0, 60),
          avatarUrl: sanitizeMediaUrl(user.avatarUrl || ''),
          visitsCount: 0,
          invitesSentCount: 0,
          totalReferrals: 0,
          verifiedReferrals: 0,
          monthKey: currentMonth,
          monthlyVerifiedReferrals: 0,
          unlockedRewards: [] as ReferralRewardKey[],
          createdAt: now,
          updatedAt: now,
        };
        tx.set(codeRef, docData);
        return docData;
      });
      if (created) {
        publicBadgesCache.set(user.uid, { rewards: [], fetchedAt: Date.now() });
        return { ...created, createdAt: null, updatedAt: null };
      }
    } catch (error) {
      if (attempt === 7) {
        handleFirestoreError(error, OperationType.CREATE, `referralCodes/${candidate}`);
      }
    }
  }

  throw new Error('Could not generate a unique referral code. Please try again.');
}

async function logMissingRewardRecords(
  uid: string,
  code: string,
  unlockedRewards: ReferralRewardKey[]
): Promise<void> {
  if (unlockedRewards.length === 0) return;
  await Promise.all(
    unlockedRewards.map(async (rewardKey) => {
      const def = REFERRAL_MILESTONES.find((m) => m.key === rewardKey);
      if (!def) return;
      const rewardId = `${uid}_${rewardKey}`;
      const rewardRef = doc(db, 'referralRewards', rewardId);
      try {
        const snap = await getDoc(rewardRef);
        if (snap.exists()) return;
        await setDoc(rewardRef, {
          id: rewardId,
          uid,
          code,
          rewardKey,
          milestone: def.threshold,
          title: def.title,
          rewardType: def.type,
          unlockedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal reward log write (already saved in referralCodes.unlockedRewards)
      }
    })
  );
}

export async function recordReferralInvite(
  user: UserPublic,
  code: string,
  channel: ReferralChannel,
  targetHint = ''
): Promise<void> {
  const cleanCode = normalizeReferralCode(code);
  if (!isValidReferralCodeFormat(cleanCode)) return;
  const inviteId = `inv_${user.uid.slice(0, 8)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanHint = targetHint.trim().slice(0, 80);

  try {
    await setDoc(doc(db, 'referralInvites', inviteId), {
      id: inviteId,
      referrerUid: user.uid,
      code: cleanCode,
      channel,
      targetHint: cleanHint,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'referralCodes', cleanCode), {
      invitesSentCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `referralInvites/${inviteId}`);
  }
}

export async function deleteReferralInvite(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'referralInvites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `referralInvites/${inviteId}`);
  }
}

/**
 * First-touch referral attribution called after a user is verified and their profile exists.
 * Never overwrites an existing referral attribution and strictly prevents self-referrals.
 */
export async function attributeReferralAfterAuth(newUser: UserPublic, explicitCode?: string): Promise<boolean> {
  if (!auth.currentUser || !auth.currentUser.emailVerified || auth.currentUser.uid !== newUser.uid) {
    return false;
  }

  // Fast local guard to avoid redundant Firestore checks once attributed
  try {
    if (window.localStorage.getItem(`${REFERRAL_ATTRIBUTION_LOCK_KEY}_${newUser.uid}`) === '1') {
      return false;
    }
  } catch {
    // ignore storage errors
  }

  const candidateCode = normalizeReferralCode(explicitCode || getStoredReferralCode());
  if (!isValidReferralCodeFormat(candidateCode)) return false;

  const referralRef = doc(db, 'referrals', newUser.uid);
  const codeRef = doc(db, 'referralCodes', candidateCode);
  const currentMonth = getCurrentMonthKey();

  try {
    let referrerUid = '';
    const attributed = await runTransaction(db, async (tx) => {
      const existingAttribution = await tx.get(referralRef);
      if (existingAttribution.exists()) {
        // NEVER overwrite an existing referral attribution
        return false;
      }
      const codeSnap = await tx.get(codeRef);
      if (!codeSnap.exists()) {
        return false;
      }
      const codeData = codeSnap.data() as ReferralCodeDoc;
      if (codeData.uid === newUser.uid) {
        // Prevent self-referral
        return false;
      }
      referrerUid = codeData.uid;
      const sameMonth = codeData.monthKey === currentMonth;
      const now = serverTimestamp();

      tx.set(referralRef, {
        refereeUid: newUser.uid,
        refereeUsername: newUser.username,
        refereeDisplayName: (newUser.displayName || newUser.username).slice(0, 60),
        refereeAvatar: sanitizeMediaUrl(newUser.avatarUrl || ''),
        referrerUid: codeData.uid,
        code: candidateCode,
        monthKey: currentMonth,
        status: 'verified',
        createdAt: now,
        verifiedAt: now,
      });

      tx.update(codeRef, {
        totalReferrals: increment(1),
        verifiedReferrals: increment(1),
        monthKey: currentMonth,
        monthlyVerifiedReferrals: sameMonth ? increment(1) : 1,
        visitsCount: increment(1),
        updatedAt: now,
      });

      return true;
    });

    try {
      window.localStorage.setItem(`${REFERRAL_ATTRIBUTION_LOCK_KEY}_${newUser.uid}`, '1');
    } catch {
      // ignore storage errors
    }
    clearPendingReferralCode();

    // Send a real-time notification to the referrer
    if (attributed && referrerUid && referrerUid !== newUser.uid) {
      const notifId = `ref_${newUser.uid.slice(0, 12)}_${referrerUid.slice(0, 12)}`;
      try {
        await setDoc(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientId: referrerUid,
          actorId: newUser.uid,
          actorName: (newUser.displayName || newUser.username).slice(0, 60),
          actorUsername: newUser.username,
          actorAvatar: sanitizeMediaUrl(newUser.avatarUrl || ''),
          type: 'referral',
          targetId: candidateCode,
          targetPreview: `Joined using your invite code ${candidateCode}!`,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal notification write
      }
    }

    return attributed;
  } catch (error) {
    console.warn('Referral attribution skipped:', error);
    return false;
  }
}

export async function fetchMyAttribution(uid: string): Promise<ReferralRecord | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'referrals', uid));
    return snap.exists() ? (snap.data() as ReferralRecord) : null;
  } catch {
    return null;
  }
}

export function subscribeReferralDashboard(
  uid: string,
  user: UserPublic,
  callbacks: {
    onCodeUpdate: (codeDoc: ReferralCodeDoc) => void;
    onReferralsUpdate: (referrals: ReferralRecord[]) => void;
    onInvitesUpdate: (invites: ReferralInviteRecord[]) => void;
    onRewardsUpdate: (rewards: ReferralRewardRecord[]) => void;
    onError?: (err: Error) => void;
  }
): () => void {
  let cancelled = false;
  const unsubs: Unsubscribe[] = [];

  void (async () => {
    try {
      const codeDoc = await ensureReferralCodeForUser(user);
      if (cancelled) return;
      callbacks.onCodeUpdate(codeDoc);

      const codeUnsub = onSnapshot(
        doc(db, 'referralCodes', codeDoc.code),
        (snap) => {
          if (!snap.exists()) return;
          const next = snap.data() as ReferralCodeDoc;
          callbacks.onCodeUpdate(next);

          // Automatically unlock newly crossed milestone rewards!
          const expected = getUnlockedRewardKeysForCount(next.verifiedReferrals);
          const currentSet = new Set(next.unlockedRewards || []);
          const missing = expected.filter((k) => !currentSet.has(k));
          if (missing.length > 0 && auth.currentUser?.uid === uid) {
            void updateDoc(doc(db, 'referralCodes', next.code), {
              unlockedRewards: expected,
              updatedAt: serverTimestamp(),
            }).then(() => {
              publicBadgesCache.set(uid, { rewards: expected, fetchedAt: Date.now() });
              return logMissingRewardRecords(uid, next.code, expected);
            }).catch((err) => {
              console.warn('Reward unlock sync deferred:', err);
            });
          } else {
            publicBadgesCache.set(uid, { rewards: next.unlockedRewards || [], fetchedAt: Date.now() });
          }
        },
        (err) => {
          callbacks.onError?.(err);
        }
      );
      unsubs.push(codeUnsub);
    } catch (err) {
      callbacks.onError?.(err instanceof Error ? err : new Error('Failed to load referral code.'));
    }
  })();

  const refsQ = query(
    collection(db, 'referrals'),
    where('referrerUid', '==', uid),
    limit(100)
  );
  unsubs.push(
    onSnapshot(
      refsQ,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ReferralRecord)
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        callbacks.onReferralsUpdate(list);
      },
      (err) => callbacks.onError?.(err)
    )
  );

  const invitesQ = query(
    collection(db, 'referralInvites'),
    where('referrerUid', '==', uid),
    limit(100)
  );
  unsubs.push(
    onSnapshot(
      invitesQ,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ReferralInviteRecord)
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        callbacks.onInvitesUpdate(list);
      },
      (err) => callbacks.onError?.(err)
    )
  );

  const rewardsQ = query(
    collection(db, 'referralRewards'),
    where('uid', '==', uid),
    limit(20)
  );
  unsubs.push(
    onSnapshot(
      rewardsQ,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ReferralRewardRecord)
          .sort((a, b) => b.milestone - a.milestone);
        callbacks.onRewardsUpdate(list);
      },
      (err) => callbacks.onError?.(err)
    )
  );

  return () => {
    cancelled = true;
    for (const u of unsubs) u();
  };
}

export async function fetchMonthlyLeaderboard(monthKey = getCurrentMonthKey()): Promise<ReferralCodeDoc[]> {
  try {
    // Query by monthKey without composite index requirement, then sort client-side
    const q = query(
      collection(db, 'referralCodes'),
      where('monthKey', '==', monthKey),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ReferralCodeDoc)
      .filter((entry) => entry.monthlyVerifiedReferrals > 0 || entry.verifiedReferrals > 0)
      .sort((a, b) => {
        if (b.monthlyVerifiedReferrals !== a.monthlyVerifiedReferrals) {
          return b.monthlyVerifiedReferrals - a.monthlyVerifiedReferrals;
        }
        return b.verifiedReferrals - a.verifiedReferrals;
      })
      .slice(0, 50);
  } catch (error) {
    console.warn('Could not load monthly leaderboard:', error);
    return [];
  }
}

export function subscribeMonthlyLeaderboard(
  monthKey: string,
  onChange: (entries: ReferralCodeDoc[]) => void
): () => void {
  const q = query(
    collection(db, 'referralCodes'),
    where('monthKey', '==', monthKey),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => d.data() as ReferralCodeDoc)
        .filter((entry) => entry.monthlyVerifiedReferrals > 0 || entry.verifiedReferrals > 0)
        .sort((a, b) => {
          if (b.monthlyVerifiedReferrals !== a.monthlyVerifiedReferrals) {
            return b.monthlyVerifiedReferrals - a.monthlyVerifiedReferrals;
          }
          return b.verifiedReferrals - a.verifiedReferrals;
        })
        .slice(0, 50);
      onChange(sorted);
    },
    (err) => {
      console.warn('Leaderboard snapshot error:', err);
    }
  );
}

export async function fetchUserPublicReferralBadges(
  uid: string,
  forceRefresh = false
): Promise<ReferralRewardKey[]> {
  if (!uid) return [];
  const cached = publicBadgesCache.get(uid);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < BADGES_CACHE_TTL_MS) {
    return cached.rewards;
  }
  try {
    const codeDoc = await getReferralCodeForUser(uid);
    const rewards = codeDoc?.unlockedRewards || [];
    publicBadgesCache.set(uid, { rewards, fetchedAt: Date.now() });
    return rewards;
  } catch {
    return cached?.rewards || [];
  }
}

export async function fetchUserReferralProgress(
  uid: string,
  forceRefresh = false
): Promise<{ verifiedReferrals: number; unlockedRewards: ReferralRewardKey[] }> {
  if (!uid) return { verifiedReferrals: 0, unlockedRewards: [] };
  const cached = publicBadgesCache.get(uid);
  try {
    const codeDoc = await getReferralCodeForUser(uid);
    const verifiedReferrals =
      typeof codeDoc?.verifiedReferrals === 'number' && Number.isFinite(codeDoc.verifiedReferrals)
        ? Math.max(0, Math.floor(codeDoc.verifiedReferrals))
        : 0;
    const rewards = codeDoc?.unlockedRewards || [];
    publicBadgesCache.set(uid, { rewards, fetchedAt: Date.now() });
    return { verifiedReferrals, unlockedRewards: rewards };
  } catch {
    return {
      verifiedReferrals: 0,
      unlockedRewards: !forceRefresh && cached ? cached.rewards : [],
    };
  }
}

export function hasUnlockedReferralTheme(unlockedRewards: ReferralRewardKey[] | undefined): boolean {
  if (!unlockedRewards) return false;
  return unlockedRewards.includes('exclusive_theme');
}
