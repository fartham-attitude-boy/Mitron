# Mitron Firestore Security Specification

## 1. Data Invariants & Relationship Mapping

- **Master Source of Truth**: `/users/{userId}` is the owner root document for each authenticated, email-verified student (`request.auth.uid == userId && request.auth.token.email_verified == true`).
- **Subcollection Master Gate**: Every document in `/users/{userId}/tasks/{taskId}`, `/users/{userId}/notes/{noteId}`, `/users/{userId}/homework/{homeworkId}`, `/users/{userId}/milestones/{milestoneId}`, and `/users/{userId}/chatMessages/{messageId}` requires the parent `/users/{userId}` document to exist (`exists(/databases/$(database)/documents/users/$(userId))`) and enforces `ownerId == request.auth.uid`.
- **PII Isolation (Split Collection)**: `/users/{userId}` is strictly owner-only (`get`, `create`, `update`; `list` denied). Public squad rankings live in `/leaderboard/{userId}` with only non-PII fields (`displayName`, `grade`, `xp`, `streakDays`, `isPublic`, `ownerId`, `createdAt`, `updatedAt`).
- **Temporal Integrity**: `createdAt == request.time` on create and immutable on update; `updatedAt == request.time` on create and update.
- **Volumetric & Schema Enforcement**: All strings enforce exact `.size()` bounds, all arrays enforce `.size() <= MAX` and element-0 type checks, and every write validates exact allowed/required keys (`hasAll` + `hasOnly`) and action-scoped `affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Cross-User Profile Read (PII Leak)**: User B (`uid_b`) attempts `get /users/uid_a` -> `PERMISSION_DENIED`.
2. **Blanket User List Scrape**: User A attempts `list /users` -> `PERMISSION_DENIED`.
3. **Owner Spoofing on Create**: User A attempts `create /users/uid_a/tasks/t1` with `ownerId: "uid_b"` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: User A attempts `create /users/uid_a` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Unverified Email Write**: User A with `email_verified: false` attempts `create /users/uid_a/tasks/t1` -> `PERMISSION_DENIED`.
6. **Orphaned Subcollection Write**: User A without an existing `/users/uid_a` doc attempts `create /users/uid_a/tasks/t1` -> `PERMISSION_DENIED`.
7. **ID Poisoning Attack**: User A attempts `create /users/uid_a/tasks/invalid$$id` or >128 char doc ID -> `PERMISSION_DENIED`.
8. **Immutable Field Tampering (`createdAt` / `ownerId`)**: User A attempts `update /users/uid_a/tasks/t1` altering `createdAt` or `ownerId` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User A attempts `create /users/uid_a/tasks/t1` with a forged past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
10. **Value Poisoning on Update**: User A attempts `update /users/uid_a/tasks/t1` setting `title` to a 500-char string (exceeds `maxLength: 160`) -> `PERMISSION_DENIED`.
11. **Array Exhaustion Attack**: User A attempts `update /users/uid_a` with 50 items in `subjects` (exceeds max 10) -> `PERMISSION_DENIED`.
12. **Private Leaderboard Scraping**: User B queries `/leaderboard` without filtering `isPublic == true` (attempting to read a doc where `isPublic == false`) -> `PERMISSION_DENIED`.
