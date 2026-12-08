# ANITRACK Security Specification

## 1. Data Invariants
1. A `UserProfile` at `/users/{userId}` can only be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Every `UserProfile` must contain `uid == request.auth.uid`, valid `username` (2..32 chars), `email` (3..160 chars), `avatarUrl` (<= 65000 chars), `theme` in `['dark', 'light']`, and server-enforced `createdAt == request.time` and `updatedAt == request.time`.
3. `uid` and `createdAt` on `/users/{userId}` are immutable after creation.
4. A `LibraryAnimeEntry` at `/users/{userId}/library/{animeKey}` can only be read, listed, created, updated, or deleted when `request.auth.uid == userId`, `email_verified == true`, and `ownerId == request.auth.uid` (and the parent `/users/{userId}` profile exists).
5. `animeKey` in the document payload must match `{animeKey}` in the path and conform to `^[a-zA-Z0-9_\-]+$` (<= 128 chars).
6. `watchedCount` must be `>= 0 && <= 5000`, `watchedMinutes` must be `>= 0 && <= 1000000`, `avgDuration` must be `>= 1 && <= 600`, `genres` array size must be `<= 15`, and `watchedEpisodes` / `episodeOverrides` maps must each have size `<= 5000`.
7. Shadow fields (unexpected keys) and oversized strings (> schema bounds) must be rejected on both `create` and `update`.
8. Blanket reads (`allow list` without owner check, or cross-user `get` on PII) are strictly denied.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Profile Read**: User B attempts `get(/users/userA)` -> `PERMISSION_DENIED`.
2. **Cross-User Profile Write**: User B attempts `set(/users/userA, { uid: 'userB', ... })` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: User A with `email_verified: false` attempts to create `/users/userA` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Profile**: User A creates `/users/userA` with extra key `{ isAdmin: true }` -> `PERMISSION_DENIED`.
5. **Client-Spoofed Timestamp**: User A creates `/users/userA` with `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
6. **Immutable UID Mutation**: User A updates `/users/userA` attempting to change `uid` -> `PERMISSION_DENIED`.
7. **Oversized Avatar DoS**: User A updates `/users/userA` with `avatarUrl` of 70,000 characters -> `PERMISSION_DENIED`.
8. **Orphan Library Entry**: User A creates `/users/userA/library/anilist-1` before `/users/userA` exists -> `PERMISSION_DENIED`.
9. **Path ID Poisoning**: User A creates `/users/userA/library/bad$key/with/spaces` -> `PERMISSION_DENIED`.
10. **OwnerId Spoofing on Library**: User A creates `/users/userA/library/anilist-1` with `ownerId: 'userB'` -> `PERMISSION_DENIED`.
11. **Invalid Track Status**: User A updates `/users/userA/library/anilist-1` with `trackStatus: 'SuperFavorite'` -> `PERMISSION_DENIED`.
12. **Negative Watch Minutes Manipulation**: User A updates `/users/userA/library/anilist-1` with `watchedMinutes: -500` -> `PERMISSION_DENIED`.
