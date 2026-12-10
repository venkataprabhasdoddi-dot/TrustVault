# TrustVault REST API Documentation

Base URL: `/api` (or `https://<backend-domain>/api` in production)

## Authentication & Security Model

- **Session Cookie**: `trustvault_token` (HTTP-only, `SameSite=Lax` in dev, `SameSite=None; Secure` in production).
- **CSRF Protection**: State-changing authenticated endpoints (`POST`, `PATCH`, `DELETE`) require header `X-CSRF-Token`, provided by `/api/auth/login` and `/api/auth/me` and kept only in React memory.
- **Error Format**:
```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Human-readable error message"
  }
}
```

---

## 1. Authentication Endpoints

### `POST /api/auth/register`
Registers a new user account with `role: "user"`.
- **Body**: `{ "name": "Alice Mercer", "email": "alice@example.com", "password": "Password123!" }`
- **Response `201`**: `{ "message": "Registration successful", "user": { ... } }`
- **Audit**: Appends `REGISTER`.

### `POST /api/auth/login`
Authenticates user, creates a `Session` document with SHA-256 `tokenHash`, sets `trustvault_token` HttpOnly cookie, and returns CSRF token.
- **Body**: `{ "email": "alice@example.com", "password": "Password123!" }`
- **Response `200`**: `{ "message": "Login successful", "user": { ... }, "csrfToken": "<hex>" }`
- **Audit**: Appends `LOGIN`.

### `POST /api/auth/logout`
Requires auth + `X-CSRF-Token`. Revokes active MongoDB session (`revokedAt`) and clears cookie.
- **Response `200`**: `{ "message": "Logged out successfully" }`
- **Audit**: Appends `LOGOUT`.

### `GET /api/auth/me`
Requires auth. Returns current authenticated user profile and fresh CSRF token.
- **Response `200`**: `{ "user": { ... }, "csrfToken": "<hex>" }`

---

## 2. Document Endpoints

### `POST /api/documents/upload`
Requires auth + `X-CSRF-Token`. Multipart `file` field. Validates extension, MIME type, magic bytes, and `MAX_FILE_SIZE_MB`, computes SHA-256 checksum, uploads to GridFS (`trustvault_files`), creates metadata, and writes `UPLOAD` audit log.
- **Allowed extensions**: `.pdf`, `.docx`, `.xlsx`, `.txt`, `.png`, `.jpg`, `.jpeg`
- **Response `201`**: `{ "message": "...", "document": { "id", "ownerId", "originalFileName", "mimeType", "fileSize", "checksum", "createdAt", "updatedAt" } }`

### `GET /api/documents/owned`
Requires auth. Returns active documents owned by the current user with `activeShareCount`.

### `GET /api/documents/shared`
Requires auth. Returns active shares where current user is the recipient, including owner metadata and `permission` (`VIEW` | `DOWNLOAD`).

### `GET /api/documents/:id`
Requires auth. Verifies ownership or active share (`VIEW`/`DOWNLOAD`). Returns safe document metadata and `effectivePermission`.

### `GET /api/documents/:id/view`
Requires auth. Verifies ownership or active `VIEW`/`DOWNLOAD` share before opening GridFS stream. Streams file with `Content-Disposition: inline`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`.
- **Audit**: Appends `VIEW`.

### `GET /api/documents/:id/download`
Requires auth. Verifies ownership or active `DOWNLOAD` share (`VIEW`-only users receive `403 Forbidden`). Streams file with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`.
- **Audit**: Appends `DOWNLOAD`.

### `DELETE /api/documents/:id`
Requires auth + `X-CSRF-Token`. Owner-only (`403` for non-owners). Soft-deletes metadata, revokes all active shares, deletes GridFS chunks/files, and appends `DELETE`.

---

## 3. Sharing & Revocation Endpoints

### `POST /api/shares`
Requires auth + `X-CSRF-Token`. Owner-only.
- **Body**: `{ "documentId": "<24-hex>", "recipientEmail": "bob@example.com", "permission": "VIEW" | "DOWNLOAD" }`
- **Response `201`**: `{ "message": "Document shared successfully", "share": { ... } }`
- **Audit**: Appends `SHARE`.

### `GET /api/shares/document/:documentId`
Requires auth. Owner-only. Lists all shares (`ACTIVE` and `REVOKED`) for `:documentId`.

### `PATCH /api/shares/:shareId`
Requires auth + `X-CSRF-Token`. Owner-only. Updates permission on an `ACTIVE` share.
- **Body**: `{ "permission": "VIEW" | "DOWNLOAD" }`
- **Audit**: Appends `SHARE` with `PERMISSION_UPDATED` metadata.

### `DELETE /api/shares/:shareId`
Requires auth + `X-CSRF-Token`. Owner-only. Immediately marks share `REVOKED` with `revokedAt` timestamp.
- **Audit**: Appends `REVOKE`.

---

## 4. Audit Endpoints (Read-Only)

### `GET /api/audit/my`
Requires auth. Returns audit entries where user is actor or target, plus global hash-chain integrity report.

### `GET /api/audit/document/:documentId`
Requires auth. Owner-only. Returns document audit entries and hash-chain integrity verification.

### `GET /api/audit/verify/:documentId`
Requires auth. Owner-only. Recomputes SHA-256 hash chain from genesis and validates sequence continuity + `AuditChainHead`.

---

## 5. Admin Endpoints

### `GET /api/admin/users`
Requires auth + `role === 'admin'`. Lists users (without `passwordHash`) with document and share counts.

### `GET /api/admin/audit`
Requires auth + `role === 'admin'`. Supports optional `?action=...` query filter and returns global audit logs plus hash-chain integrity verification.
