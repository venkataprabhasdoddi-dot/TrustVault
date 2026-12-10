# AI-Assisted Development Log (`PROMPTS.md`)

This file documents the engineering workflow, prompts, issues uncovered during verification, and fixes applied while building TrustVault.

---

## 1. Architecture & Implementation Prompts

- **Phase 1–2 (Architecture, Schemas & GridFS)**: Designed the layered Express + TypeScript backend, Mongoose schemas (`users`, `documents`, `shares`, `auditlogs`, `auditchainhead`, `sessions`), and `GridFSStorageService` using bucket `trustvault_files`.
- **Phase 3–5 (Auth, RBAC, Sharing & Revocation)**: Built `AuthService`, `PermissionService`, `DocumentService`, `SharingService`, and `RevocationService` with `HttpOnly` cookies, MongoDB session revocation, `X-CSRF-Token` validation, and magic-byte upload verification.
- **Phase 6 (Tamper-Evident Audit Chain)**: Built `AuditService` with canonical JSON serialization, `AsyncMutex` concurrency control, and `AuditIntegrityService` verification.
- **Phase 7 (Frontend Dashboard)**: Built the 11 React + TypeScript + Tailwind pages with dark navy cybersecurity layout, `AuthContext` (in-memory CSRF only, zero `localStorage` auth tokens), and authenticated blob `DocumentViewerModal`.
- **Phase 8 (Adversarial Security Testing)**: Built the Vitest + Supertest + MongoDB Memory Server test suite mapping tests to Guarantees G1–G5.

---

## 2. Issues Discovered During Development & Testing (Honest Record)

### Issue 1: Mongoose vs `mongodb` Nested Driver Type Skew (`db.ts`)
- **What happened**: TypeScript rejected passing `mongoose.connection.db` into `new GridFSBucket(db)` imported from top-level `mongodb` because Mongoose 8 bundled its own nested `mongodb` type declarations (`private driverInfoList`).
- **How identified**: `npm --prefix backend run typecheck` failed with `TS2345`.
- **Correction**: Instantiated `new mongoose.mongo.GridFSBucket(db, { bucketName: 'trustvault_files' })`, which uses the exact official `mongodb` driver bound to Mongoose's active connection.
- **Verification**: `npm --prefix backend run typecheck` and `build` succeeded with exit code 0, and GridFS integration tests verified `trustvault_files.files` and `trustvault_files.chunks` creation and cleanup.

### Issue 2: Mongoose 8 `pre()` Hook Type Overload (`AuditLog.ts`)
- **What happened**: Iterating an array of hook names (`'updateOne'`, `'deleteOne'`, etc.) with `auditLogSchema.pre(hook, ...)` failed TypeScript overload resolution in Mongoose 8.
- **How identified**: `npm --prefix backend run typecheck` reported `TS2769`.
- **Correction**: Replaced the loop with a single typed regex pre-hook `auditLogSchema.pre(/^(updateOne|updateMany|findOneAndUpdate|replaceOne|findOneAndReplace|deleteOne|deleteMany|findOneAndDelete|findOneAndRemove)$/, ...)` blocking all query-level mutations and deletions.
- **Verification**: Test `[G5-02]` verified `AuditLogModel.updateOne` and `AuditLogModel.deleteOne` both reject with `/append-only/i`.

### Issue 3: Tail-Entry Deletion Gap in Hash-Chain Verification (`[G5-03]`)
- **What happened**: During the initial run of `[G5-03]`, deleting the very last audit entry (`UPLOAD`, sequence #3 out of 3) left entries `[1, 2]` as a valid-looking shorter prefix, so `verifyGlobalChain()` returned `valid: true` instead of detecting the missing tail entry!
- **How identified**: Test `[G5-03]` failed with `AssertionError: expected true to be false`.
- **Correction**:
  1. Added `AuditChainHeadModel` (`auditchainhead` collection) updated atomically whenever `AuditService.logEvent()` appends an entry.
  2. Updated `AuditIntegrityService.verifyGlobalChain()` to cross-check `entries.length` and the final entry's `sequenceNumber` + `entryHash` against `AuditChainHead`.
  3. Expanded `[G5-03]` to test field tampering, middle-entry deletion, AND tail-entry deletion.
- **Verification**: Re-running `npm --prefix backend run test:security` passed `[G5-03]` and all 14 tests.

### Issue 4: Vite `import.meta.env` Type Definition (`frontend/src/vite-env.d.ts`)
- **What happened**: `tsc --noEmit` in `frontend/` failed with `Property 'env' does not exist on type 'ImportMeta'`.
- **How identified**: Running `npm --prefix frontend run typecheck`.
- **Correction**: Added `frontend/src/vite-env.d.ts` with `/// <reference types="vite/client" />`.
- **Verification**: `npm --prefix frontend run typecheck` and `npm --prefix frontend run build` succeeded cleanly.
