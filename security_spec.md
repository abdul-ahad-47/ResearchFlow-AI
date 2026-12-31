# ResearchFlow AI — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Ownership**: Every `/users/{userId}` document belongs exclusively to `userId == request.auth.uid`. Every `/projects/{projectId}` document belongs exclusively to `resource.data.ownerId == request.auth.uid`.
2. **Master Gate Relational Sync**: Subcollections `/projects/{projectId}/sources/{sourceId}` and `/projects/{projectId}/agentLogs/{logId}` must verify that the parent `/projects/{projectId}` document exists and its `ownerId == request.auth.uid` via `get()`.
3. **Immutable Identity & Timestamps**: `ownerId`, `projectId`, `uid`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Verified User Gate**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
5. **Terminal State Locking**: Once a project reaches `status == 'approved'` with `userApproved == true`, the manuscript and results are locked unless explicitly reopened via a dedicated status transition action (`reopen` -> `awaiting_approval` and `userApproved: false`).
6. **Path & Size Hardening**: Every document ID matches `^[a-zA-Z0-9_-]+$` (`<= 128` chars), and every string and array field has strict size bounds.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Project Create**: Anonymous caller tries `create /projects/proj_1`.
2. **Unverified Email Write**: Authenticated caller with `email_verified: false` tries `create /projects/proj_1`.
3. **Owner Spoofing on Create**: User A tries `create /projects/proj_1` with `ownerId: "user_B"`.
4. **Shadow Field Injection on Create**: User A tries `create /projects/proj_1` with extra field `isAdmin: true`.
5. **Client Timestamp Forgery**: User A tries `create /projects/proj_1` with `createdAt` set to a backdated timestamp instead of `request.time`.
6. **ID Poisoning Attack**: User A tries `create /projects/invalid..id$$` or a 300-character ID.
7. **Cross-Tenant List Query**: User B runs `list /projects` without `where('ownerId', '==', uid)` or filtering for User A.
8. **Cross-Tenant Source Injection**: User B tries `create /projects/proj_A/sources/src_1` using `ownerId: "user_B"` against User A's project.
9. **Immutable Owner Swap on Update**: User A tries `update /projects/proj_1` changing `ownerId` to `"user_B"`.
10. **PII Read Leak**: User B tries `get /users/user_A`.
11. **Terminal State Tampering**: User A tries to overwrite `paper` on an `approved` project without first reopening it (`status == 'approved'` lock).
12. **Array / String Resource Exhaustion**: User A sends `authors` with 500 items or a `topic` of 10,000 characters.
