# TrustVault Threat Model (`THREATS.md`)

This document analyzes security threats against TrustVault, their potential impact, implemented mitigations, and the automated tests verifying them.

---

## 1. Broken Access Control
- **Attack Scenario**: An authenticated user directly calls `GET /api/documents/:id/view` or `GET /api/documents/:id/download` for a private document belonging to another user, bypassing frontend navigation.
- **Impact**: Unauthorized exposure of confidential documents.
- **Mitigation**: All document routes run `requireAuth` and `PermissionService.authorizeDocumentAction()`, querying live `documents` and `shares` collections before opening any GridFS stream.
- **Relevant Test**: `[G1-01]`, `[G1-02]` in `backend/src/tests/security.test.ts`.

## 2. Insecure Direct Object Reference (IDOR)
- **Attack Scenario**: An attacker substitutes another document's ObjectId or another user's `shareId` into API endpoints (`/api/documents/:id`, `/api/shares/:shareId`, `/api/audit/document/:documentId`).
- **Impact**: Unauthorized viewing, downloading, permission tampering, or deletion of another user's resources.
- **Mitigation**: `PermissionService` verifies `document.ownerId === userId` for all `MANAGE` and `AUDIT` operations, and checks active `(documentId, sharedWithUserId, status: 'ACTIVE')` records for `VIEW`/`DOWNLOAD`.
- **Relevant Test**: `[G1-02]`, `[G1-03]`, `[G4-01]`.

## 3. Privilege Escalation
- **Attack Scenario**: (a) User registers with `role: "admin"` in JSON payload; (b) `VIEW`-only recipient attempts to upgrade their own `shareId` to `DOWNLOAD`; (c) non-admin requests `/api/admin/users`.
- **Impact**: Unauthorized administrative access or capability elevation.
- **Mitigation**: `AuthService.register` hardcodes `role: 'user'` regardless of input; `SharingService.updateSharePermission` enforces owner-only `'MANAGE'` permission; `adminRoutes` enforces `requireAdmin`.
- **Relevant Test**: `[G4-01]`, `[G3-01]`.

## 4. Permission Bypass (VIEW vs DOWNLOAD)
- **Attack Scenario**: A recipient granted `VIEW` permission manually calls `GET /api/documents/:id/download` using curl or browser DevTools instead of clicking UI buttons.
- **Impact**: Unauthorized offline exfiltration via attachment download endpoint.
- **Mitigation**: `PermissionService` explicitly distinguishes `'VIEW'` and `'DOWNLOAD'` actions and rejects `VIEW`-only shares on `/download` with `403 Forbidden`.
- **Relevant Test**: `[G3-01]`.

## 5. Revoked Link / Share Reuse
- **Attack Scenario**: After access is revoked, a former recipient replays previously bookmarked `/api/documents/:id/view`, `/api/documents/:id/download`, or `/api/shares/:shareId` URLs.
- **Impact**: Continued unauthorized access after owner revocation.
- **Mitigation**: Zero permission caching, zero signed/permanent URLs, and live `status: 'ACTIVE'` checks in MongoDB on every single request.
- **Relevant Test**: `[G2-01]`.

## 6. GridFS File ID Guessing
- **Attack Scenario**: An attacker guesses or leaks a GridFS `files._id` and sends it to `/api/documents/:id/view` or `/download`, or tries to access GridFS directly.
- **Impact**: Bypassing application metadata authorization to retrieve raw file chunks.
- **Mitigation**: `gridFsFileId` is omitted from client DTOs (`toSafeDocumentDto`), GridFS is never exposed outside Express, and `/api/documents/:id` looks up `VaultDocumentModel._id` (not `gridFsFileId`).
- **Relevant Test**: `[G1-03]`.

## 7. Malicious File Uploads
- **Attack Scenario**: Attacker uploads `.html`/`.exe` scripts, renames HTML/XSS payloads to `.pdf`, or sends multi-hundred-MB payloads to exhaust memory.
- **Impact**: Stored XSS, polyglot execution, or Denial of Service.
- **Mitigation**: `validateUploadedFile` enforces extension allowlist, MIME allowlist, binary magic-byte signatures (`%PDF-`, PNG, JPEG, ZIP/OOXML, UTF-8 text without NUL bytes), Multer `MAX_FILE_SIZE_MB` limits, `X-Content-Type-Options: nosniff`, and restrictive `Content-Security-Policy` headers on `/view`.
- **Relevant Test**: `GridFS Storage & Upload Validation` suite in `security.test.ts`.

## 8. Session Theft & Post-Logout Reuse
- **Attack Scenario**: XSS script tries to read tokens from `localStorage`, or a captured cookie is replayed after the user logs out.
- **Impact**: Account takeover.
- **Mitigation**: JWTs are stored exclusively in `HttpOnly` cookies (`Secure` in production), never in `localStorage`. Logout sets `revokedAt` in MongoDB `sessions`, and `AuthService.verifySessionToken` checks live session revocation state on every request.
- **Relevant Test**: `[G1-04]`.

## 9. Cross-Site Request Forgery (CSRF)
- **Attack Scenario**: A malicious third-party website tricks an authenticated user's browser into submitting a cookie-authenticated `POST /api/shares` or `DELETE /api/documents/:id`.
- **Impact**: Unauthorized sharing or deletion of victim's documents.
- **Mitigation**: `verifyCsrf` middleware requires `X-CSRF-Token` (HMAC-SHA256 bound to `sessionId`) on all authenticated state-changing requests, fetched over CORS-restricted JSON APIs and held only in React memory.
- **Relevant Test**: `[G1-04]`.

## 10. Brute Force Authentication
- **Attack Scenario**: Automated credential stuffing or password guessing against `POST /api/auth/login`.
- **Impact**: Compromised user accounts.
- **Mitigation**: `express-rate-limit` (`loginRateLimiter`) caps login/registration attempts per IP window, combined with 12-round `bcrypt` hashing.
- **Relevant Test**: Configured in `backend/src/middleware/rateLimiters.ts` and mounted on `authRoutes.ts`.

## 11. Audit Log Tampering & Truncation
- **Attack Scenario**: A user attempts to alter/delete audit records via API, or an attacker with DB write access modifies a field or deletes a middle/tail audit record.
- **Impact**: Covering up unauthorized access or tampering with forensic evidence.
- **Mitigation**: No `PUT`/`PATCH`/`DELETE` audit API endpoints exist; Mongoose `pre` hooks block query updates/deletes; `AuditService` computes a deterministic canonicalized SHA-256 hash chain (`sequenceNumber`, `previousHash`, `entryHash`) and updates `AuditChainHead`; `AuditIntegrityService` detects modified fields, sequence gaps, and tail truncations.
- **Honest Limitation**: A hash chain is **tamper-evident**, not tamper-proof against a privileged MongoDB administrator or attacker with full database write privileges who rewrites the entire `auditlogs` chain from sequence #1 AND updates `auditchainhead` consistently. Mitigating total DB compromise requires external write-once-read-many (WORM) anchoring or HSM-signed checkpoints outside MongoDB.
- **Relevant Test**: `[G5-02]`, `[G5-03]`.

## 12. Audit Sequencing Race Conditions
- **Attack Scenario**: Simultaneous uploads, views, or shares trigger concurrent `AuditService.logEvent()` calls attempting to claim the same `sequenceNumber` or `previousHash`.
- **Impact**: Duplicate sequence numbers or forked hash chains.
- **Mitigation**: `AuditService` serializes writes through an in-process `AsyncMutex`, enforces `unique` indexes on `sequenceNumber`, `previousHash`, and `entryHash`, and retries on MongoDB `E11000` duplicate-key conflicts.
- **Relevant Test**: `[G5-04]`.

## 13. Unauthorized Deletion
- **Attack Scenario**: A recipient with `DOWNLOAD` permission tries to delete the shared document via `DELETE /api/documents/:id`.
- **Impact**: Data destruction for the owner and other recipients.
- **Mitigation**: `DocumentService.deleteDocument` requires `'MANAGE'` (owner-only), rejecting recipients with `403 Forbidden`. On legitimate owner deletion, metadata is soft-deleted, active shares are revoked, `DELETE` is audited, and GridFS objects are removed.
- **Relevant Test**: `[G4-01]`, GridFS deletion check.

## 14. Database Compromise / Credential Exposure
- **Attack Scenario**: Application logs, API errors, or client bundles leak `MONGODB_URI`, `passwordHash`, or raw GridFS handles.
- **Impact**: Full database compromise or password offline cracking.
- **Mitigation**: `User.passwordHash` uses `select: false` and `toJSON` scrubbing; `errorHandler` sanitizes unhandled errors; `env.ts` keeps secrets server-side; `.gitignore` excludes `.env`.
- **Relevant Test**: `Sharing Rules & Admin Endpoints` test checking `passwordHash === undefined` and `[G1-03]` checking `gridFsFileId === undefined`.
