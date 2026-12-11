# NusaStorage Firestore Security Specification

## Data Invariants
1. **Owner & Verified Identity**: All buckets, folders, files, and activities belong to a verified `ownerId` (`request.auth.uid`) or are accessible to the bootstrapped administrator (`nafisarahayu5@gmail.com` with `email_verified == true`).
2. **Referential Integrity**: Every `Folder` must reference an existing `Bucket` (or one being created atomically in the same batch via `existsAfter`). Every `StoredFile` must reference an existing `Bucket` and `Folder`.
3. **Immutable Lineage & Timestamps**: `ownerId`, `id`, `bucketId` (on folders/files), `folderId` (on files), and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Strict Payload Boundaries**: Every document enforces exact key allowlists (`hasAll` + `hasOnly`), regex-validated IDs, and bounded string sizes.
5. **No Self-Privilege Escalation**: Users cannot assign themselves `role: "admin"` when creating or updating their own `/users/{userId}` document unless they are already an admin.

## Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated bucket creation**: `POST /buckets/b1` with `request.auth == null`.
2. **Unverified email write**: `POST /buckets/b1` with `email_verified: false`.
3. **Identity spoofing**: Creating a bucket with `ownerId: "victim-uid"` different from `request.auth.uid`.
4. **Self-assigned admin role**: Creating `/users/{uid}` with `role: "admin"` as a non-admin user.
5. **Shadow field injection**: Creating a bucket with extra field `isOfficial: true`.
6. **Oversized ID poisoning**: Writing to `/buckets/<200-char-id>` exceeding 128 chars or containing invalid characters (`../`).
7. **Orphaned folder creation**: Creating a folder referencing a non-existent `bucketId`.
8. **Orphaned file metadata**: Creating a file referencing a non-existent `folderId` or `bucketId`.
9. **Spoofed timestamp**: Creating a file with `createdAt` in the past instead of `request.time`.
10. **Invalid file format**: Creating a file document with `format: "EXE"` or `sizeBytes: -1`.
11. **Cross-user list scraping**: Querying `/buckets` without filtering or reading another user's private `ownerId` documents.
12. **Cross-user PII leak**: Reading `/users/{otherUid}` as a non-owner non-admin user.
