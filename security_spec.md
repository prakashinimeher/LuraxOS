# LuraxOS Firestore Security Specification

## 1. Data Invariants
1. Every document in `/users/{userId}` and its subcollections (`notes`, `bookmarks`, `filesMeta`) is strictly owned by `userId == request.auth.uid`.
2. PII (`email`, `displayName`, `photoURL`) resides exclusively in `/users/{userId}`, readable and writable only by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true` for writes).
3. `createdAt` is immutable on update and must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
4. No arbitrary/unvalidated keys ("shadow fields") are permitted on any document.
5. All string fields enforce explicit `.size()` upper bounds, and document IDs match `^[a-zA-Z0-9_\-]+$`.
6. All `allow list` rules explicitly evaluate `resource.data.ownerId == request.auth.uid` (no client-delegated list filtering).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA/notes/note1` -> DENIED (`request.auth == null`).
2. Cross-user get of `/users/userB` while authenticated as `userA` -> DENIED (`uid != userB`).
3. Cross-user list on `/users/userB/notes` while authenticated as `userA` -> DENIED.
4. Shadow field injection on `/users/userA` create (`{ ..., isAdmin: true }`) -> DENIED (`hasOnly` check).
5. Identity spoofing on note create (`/users/userA/notes/n1` with `ownerId: "userB"`) -> DENIED (`ownerId == userId`).
6. Timestamp tampering on note create (`createdAt: Timestamp(2020-01-01)`) -> DENIED (`createdAt == request.time`).
7. Immutable `createdAt` overwrite on note update -> DENIED (`incoming().createdAt == existing().createdAt`).
8. Immutable `ownerId` mutation on note update -> DENIED (`incoming().ownerId == existing().ownerId`).
9. Resource poisoning on `note.content` (> 50,000 chars) -> DENIED (`content.size() <= 50000`).
10. ID poisoning on document path (`/users/userA/notes/bad$id!@#`) -> DENIED (`isValidId`).
11. Invalid theme enum on user profile update (`theme: "neon-purple"`) -> DENIED (`theme in ['dark', 'light']`).
12. Unverified email write attempt (`email_verified: false`) -> DENIED (`request.auth.token.email_verified == true`).
