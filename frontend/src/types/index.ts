export type UserRole = 'user' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VaultDocument {
  id: string;
  ownerId: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  checksum: string;
  createdAt: string;
  updatedAt: string;
  activeShareCount?: number;
}

export type SharePermission = 'VIEW' | 'DOWNLOAD';
export type ShareStatus = 'ACTIVE' | 'REVOKED';

export interface SharedWithMeItem {
  shareId: string;
  permission: SharePermission;
  sharedAt: string;
  document: VaultDocument;
  owner: {
    id: string;
    name: string;
    email: string;
  };
}

export interface DocumentShareRecord {
  id: string;
  documentId: string;
  sharedWithUser: {
    id: string;
    name: string;
    email: string;
  };
  permission: SharePermission;
  status: ShareStatus;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
}

export type AuditAction =
  | 'REGISTER'
  | 'LOGIN'
  | 'LOGOUT'
  | 'UPLOAD'
  | 'SHARE'
  | 'REVOKE'
  | 'VIEW'
  | 'DOWNLOAD'
  | 'DELETE';

export interface AuditLogEntry {
  _id: string;
  sequenceNumber: number;
  actorId: { _id: string; name: string; email: string; role: string } | string;
  action: AuditAction;
  documentId: { _id: string; originalFileName: string; mimeType: string } | string | null;
  targetUserId: { _id: string; name: string; email: string; role: string } | string | null;
  timestamp: string;
  metadata: Record<string, unknown>;
  previousHash: string;
  entryHash: string;
}

export interface ChainVerificationResult {
  valid: boolean;
  totalEntries: number;
  verifiedEntries: number;
  firstBrokenSequence: number | null;
  reason: string | null;
  verifiedAt: string;
  latestEntryHash: string | null;
  documentEntriesCount?: number;
}

export interface AdminUserSummary extends User {
  documentCount: number;
  activeShareCount: number;
}
