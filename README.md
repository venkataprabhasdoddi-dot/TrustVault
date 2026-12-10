# TrustVault

**Secure Document Sharing System with Server-Side Authorization and Tamper-Evident Audit Logging**

TrustVault is a full-stack cybersecurity web application built with React, TypeScript, Node.js, Express, Mongoose, MongoDB Atlas, and MongoDB GridFS. Every document is private by default, stored exclusively in MongoDB GridFS (`trustvault_files`), authorized server-side before streaming, immediately revocable, and tracked in an append-only SHA-256 hash-chained audit ledger.

---

## Main Features

- **Secure Authentication & Revocable Sessions**: `bcrypt` password hashing (12 rounds), JWT stored in `HttpOnly` cookies, server-side `sessions` collection storing SHA-256 token hashes for immediate logout revocation, CSRF verification (`X-CSRF-Token`), and Express rate limiting.
- **MongoDB GridFS Private Storage**: Uploaded files are validated by extension, MIME type, and binary magic bytes, hashed with SHA-256, and stored in GridFS bucket `trustvault_files` (`trustvault_files.files` and `trustvault_files.chunks`) with zero public URLs.
- **Server-Side Authorization (`PermissionService`)**: Live MongoDB queries verify active user status, document existence, ownership, or active share permission on every request without permission caching.
- **Granular `VIEW` vs `DOWNLOAD` Enforcement**: `VIEW` permits inline viewing via `/api/documents/:id/view` while strictly returning `403 Forbidden` on `/api/documents/:id/download`.
- **Immediate Access Revocation (`RevocationService`)**: Revoking a share updates MongoDB immediately; subsequent `view`, `download`, metadata, and legacy URL requests are blocked right away.
- **Owner-Only Management**: Only document owners can share, update permissions, revoke access, view document audit trails, or delete documents.
- **Tamper-Evident Audit Trail (`AuditService` & `AuditIntegrityService`)**: Every security event (`REGISTER`, `LOGIN`, `LOGOUT`, `UPLOAD`, `SHARE`, `REVOKE`, `VIEW`, `DOWNLOAD`, `DELETE`) is sequentially numbered, canonicalized, SHA-256 hash-chained from a genesis hash, protected by Mongoose mutation-blocking hooks, and verified against `AuditChainHead` to detect both modified entries and missing/truncated entries.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, React Router DOM, Axios, React Hook Form, Zod, React Context API
- **Backend**: Node.js, Express.js, TypeScript, Mongoose ODM, MongoDB Node.js Driver (`GridFSBucket`), JWT, bcrypt, Helmet, Express Rate Limit, Multer, Zod
- **Database & Storage**: MongoDB Atlas + MongoDB GridFS (`trustvault_files`)
- **Testing**: Vitest, Supertest, MongoDB Memory Server

---

## System Architecture

```text
User Browser
    |
    v
React + TypeScript Frontend (HttpOnly Cookie + In-Memory CSRF Token)
    |
    v
Express REST API (Helmet, CORS, Rate Limit, Cookie Parser, Zod Validation)
    |
    v
Auth & CSRF Middleware (JWT + Live Session Hash Verification)
    |
    v
PermissionService (Live MongoDB Ownership / Active Share Check)
    |
    v
Business Logic Services (Auth, Document, Sharing, Revocation, Audit, AuditIntegrity)
    |
    +--------------------------------+
    |                                |
    v                                v
MongoDB Atlas Collections       MongoDB GridFS (trustvault_files)
(users, documents, shares,      (trustvault_files.files,
 auditlogs, auditchainhead,      trustvault_files.chunks)
 sessions)
```

---

## Database & GridFS Architecture

1. **`users`**: `_id`, `name`, `email` (unique, normalized), `passwordHash` (`select: false`), `role` (`user`/`admin`), `isActive`, timestamps.
2. **`documents`**: `_id`, `ownerId`, `gridFsFileId` (unique internal reference, omitted from client API responses), `originalFileName`, `mimeType`, `fileSize`, `checksum` (SHA-256), `deletedAt`, timestamps.
3. **`shares`**: `_id`, `documentId`, `ownerId`, `sharedWithUserId`, `permission` (`VIEW`/`DOWNLOAD`), `status` (`ACTIVE`/`REVOKED`), `revokedAt`, timestamps. Partial unique index prevents duplicate active shares for the same `(documentId, sharedWithUserId)`.
4. **`auditlogs` & `auditchainhead`**: `_id`, `sequenceNumber` (unique), `actorId`, `action`, `documentId`, `targetUserId`, `timestamp`, `metadata`, `previousHash` (unique), `entryHash` (unique).
5. **`sessions`**: `_id`, `userId`, `tokenHash` (SHA-256), `expiresAt`, `revokedAt`, `createdAt`.
6. **GridFS (`trustvault_files`)**: Stores binary chunks in `trustvault_files.chunks` and metadata in `trustvault_files.files` keyed by a server-generated UUID rather than user-supplied filenames.

---

## Local Setup & Running

### Prerequisites
- Node.js 20+
- A MongoDB Atlas cluster URI (or local MongoDB instance)

### 1. Configure Environment Variables
Copy `.env.example` to `.env` (in `backend/.env` or repo root):
```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/trustvault?retryWrites=true&w=majority
JWT_SECRET=<64-char-random-hex>
SESSION_SECRET=<64-char-random-hex>
CLIENT_URL=http://localhost:5173
PORT=5000
NODE_ENV=development
MAX_FILE_SIZE_MB=10
```

### 2. Install Dependencies
```bash
npm --prefix backend install
npm --prefix frontend install
```

### 3. Run Development Servers
```bash
# Terminal 1 - Express Backend (http://localhost:5000)
npm run dev:backend

# Terminal 2 - Vite React Frontend (http://localhost:5173)
npm run dev:frontend
```

### 4. Run Automated Security & Integration Tests
```bash
npm run test:security
```
This runs the Vitest + Supertest + MongoDB Memory Server test suite covering Guarantees **G1–G5**, upload validation, GridFS storage, CSRF, and session revocation.

---

## MongoDB Atlas Configuration

1. Create a free M0 or dedicated cluster on MongoDB Atlas.
2. Create a database user with `readWrite` permissions on the `trustvault` database.
3. Configure Network Access (`IP Access List`) to allow your Render backend outbound IPs (or `0.0.0.0/0` if Render dynamic IPs are used, secured with strong credentials and TLS).
4. Copy the SRV connection string into `MONGODB_URI`.

---

## Deployment Instructions (Render + Vercel)

### Backend on Render
1. Push repository to GitHub.
2. Create a Render **Web Service** (or use included `render.yaml` Blueprint) with Root Directory `backend`.
3. Build command: `npm install && npm run build`
4. Start command: `npm start`
5. Set environment variables: `MONGODB_URI`, `JWT_SECRET`, `SESSION_SECRET`, `CLIENT_URL=https://<your-vercel-app>.vercel.app`, `NODE_ENV=production`, `MAX_FILE_SIZE_MB=10`.

### Frontend on Vercel
1. Import the GitHub repository in Vercel with Root Directory `frontend`.
2. Framework preset: `Vite` (`frontend/vercel.json` handles SPA routing).
3. Set environment variable: `VITE_API_URL=https://<your-render-backend>.onrender.com/api`.
4. Deploy and update `CLIENT_URL` on Render to match the live Vercel domain so CORS and `SameSite=None; Secure` cookies operate across origins.

---

## Documentation Index

- [API Reference](docs/API.md)
- [Threat Model](THREATS.md)
- [AI-Assisted Development Log](PROMPTS.md)
