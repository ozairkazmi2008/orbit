# ORBIT Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Integrity**: Every user-authored record (`posts`, `comments`, `likes`, `follows`, `stories`, `communities`, `messages`, `notifications`, `reports`, `usernames`) must have its author/owner/sender/actor/reporter field equal to `request.auth.uid` on creation and immutable on update.
2. **PII Isolation**: User email addresses, dates of birth, and private messaging preferences live exclusively under `/users/{userId}/private/{docId}`, readable and writable only by `userId == request.auth.uid`. Public `/users/{userId}` documents contain zero PII and are publicly readable.
3. **Unified Public Read vs. Private Confinement**: Public social records (`/users`, `public` posts, public-circle posts, public-post comments, `/follows`, `/stories`, `/communities`, and public-circle `/members`) are readable across both guest and verified sessions. Followers-only posts, private-circle members, conversations, nested `/messages`, typing, presence, bookmarks, blocks, mutes, notifications, and reports remain strictly gated by `request.auth.uid` membership/ownership.
4. **Private Messaging Confinement**: Conversations and their nested `/messages` subcollection are readable and writable only if `request.auth.uid` is present in `participantIds`.
5. **No Self-Follows or Duplicate Likes/Follows**: Follows use deterministic ID `{followerId}_{followingId}` with `followerId != followingId`; likes use deterministic `/posts/{postId}/likes/{uid}`.
6. **Email Verification & Strict Timestamps**: All writes require authenticated users with `request.auth.token.email_verified == true` and server-verified timestamps (`request.time`).
7. **Notification Integrity**: Notifications may only be read, updated (`read` flag), or deleted by `recipientId == request.auth.uid`, and created only with `actorId == request.auth.uid` and `recipientId != request.auth.uid`.
8. **Schema & Size Bounds**: Every document enforces `keys().hasAll(...) && keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on action-scoped updates, and strict `.size()` bounds on every string and array.

## 2. Adversarial "Dirty Dozen" Payloads (Must All Return `PERMISSION_DENIED`)
1. **Shadow Field Injection on Profile**: Creating `/users/{uid}` with extra field `isVerified: true` or `role: "admin"`.
2. **Identity Spoofing on Post**: Creating `/posts/{postId}` with `authorId` set to another user's UID.
3. **PII Snooping**: Calling `get` or `list` on `/users/{otherUid}/private/info` as another signed-in user.
4. **Cross-User Post Deletion**: Calling `delete` on `/posts/{postId}` where `existing().authorId != request.auth.uid`.
5. **Self-Follow Attempt**: Creating `/follows/{uid}_{uid}` with `followerId == followingId`.
6. **Duplicate / Spoofed Like**: Creating `/posts/{postId}/likes/{otherUid}` as `request.auth.uid`.
7. **Unauthorized DM Read**: Reading `/conversations/{convId}/messages/{msgId}` when `request.auth.uid` is not in the parent conversation's `participantIds`.
8. **Spoofed Notification**: Creating `/notifications/{id}` with `actorId != request.auth.uid`, or reading another user's notifications.
9. **Resource Poisoning**: Using an oversized (>128 chars) or invalid-character document ID, or a 10KB string in `username`.
10. **Immutable Field Mutation**: Updating `/posts/{postId}` to alter `authorId` or `createdAt`.
11. **Community Ownership Hijack**: Updating `/communities/{communityId}` `ownerId` or `rules` as a non-owner member.
12. **Unverified Timestamp Forgery**: Creating a post with a backdated `createdAt` not equal to `request.time`.
