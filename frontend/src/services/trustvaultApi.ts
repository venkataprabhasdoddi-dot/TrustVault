import { apiClient } from './apiClient';
import {
  AdminUserSummary,
  AuditLogEntry,
  ChainVerificationResult,
  DocumentShareRecord,
  SharePermission,
  SharedWithMeItem,
  User,
  VaultDocument
} from '../types';

export const authApi = {
  register: async (payload: { name: string; email: string; password: string }) => {
    const res = await apiClient.post<{ message: string; user: User }>('/auth/register', payload);
    return res.data;
  },
  login: async (payload: { email: string; password: string }) => {
    const res = await apiClient.post<{ message: string; user: User; csrfToken: string }>(
      '/auth/login',
      payload
    );
    return res.data;
  },
  logout: async () => {
    const res = await apiClient.post<{ message: string }>('/auth/logout');
    return res.data;
  },
  me: async () => {
    const res = await apiClient.get<{ user: User; csrfToken: string }>('/auth/me');
    return res.data;
  }
};

export const documentApi = {
  upload: async (file: File, onProgress?: (percent: number) => void) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<{ message: string; document: VaultDocument }>(
      '/documents/upload',
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (event) => {
          if (event.total && onProgress) {
            onProgress(Math.round((event.loaded * 100) / event.total));
          }
        }
      }
    );
    return res.data;
  },
  listOwned: async () => {
    const res = await apiClient.get<{ documents: VaultDocument[] }>('/documents/owned');
    return res.data.documents;
  },
  listShared: async () => {
    const res = await apiClient.get<{ documents: SharedWithMeItem[] }>('/documents/shared');
    return res.data.documents;
  },
  getDetails: async (id: string) => {
    const res = await apiClient.get<{
      document: VaultDocument;
      effectivePermission: 'OWNER' | 'VIEW' | 'DOWNLOAD';
      isOwner: boolean;
    }>(`/documents/${id}`);
    return res.data;
  },
  fetchViewBlob: async (id: string) => {
    const res = await apiClient.get<Blob>(`/documents/${id}/view`, {
      responseType: 'blob'
    });
    return res.data;
  },
  downloadFile: async (id: string, fileName: string) => {
    const res = await apiClient.get<Blob>(`/documents/${id}/download`, {
      responseType: 'blob'
    });
    const url = window.URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
  deleteDocument: async (id: string) => {
    const res = await apiClient.delete<{ message: string }>(`/documents/${id}`);
    return res.data;
  }
};

export const shareApi = {
  createShare: async (payload: {
    documentId: string;
    recipientEmail: string;
    permission: SharePermission;
  }) => {
    const res = await apiClient.post<{ message: string; share: DocumentShareRecord }>(
      '/shares',
      payload
    );
    return res.data;
  },
  listDocumentShares: async (documentId: string) => {
    const res = await apiClient.get<{ shares: DocumentShareRecord[] }>(
      `/shares/document/${documentId}`
    );
    return res.data.shares;
  },
  updatePermission: async (shareId: string, permission: SharePermission) => {
    const res = await apiClient.patch<{ message: string; share: DocumentShareRecord }>(
      `/shares/${shareId}`,
      { permission }
    );
    return res.data;
  },
  revokeShare: async (shareId: string) => {
    const res = await apiClient.delete<{ message: string; share: DocumentShareRecord }>(
      `/shares/${shareId}`
    );
    return res.data;
  }
};

export const auditApi = {
  getMyLogs: async () => {
    const res = await apiClient.get<{
      logs: AuditLogEntry[];
      integrity: ChainVerificationResult;
    }>('/audit/my');
    return res.data;
  },
  getDocumentLogs: async (documentId: string) => {
    const res = await apiClient.get<{
      logs: AuditLogEntry[];
      integrity: ChainVerificationResult;
    }>(`/audit/document/${documentId}`);
    return res.data;
  },
  verifyDocument: async (documentId: string) => {
    const res = await apiClient.get<{ verification: ChainVerificationResult }>(
      `/audit/verify/${documentId}`
    );
    return res.data.verification;
  }
};

export const adminApi = {
  listUsers: async () => {
    const res = await apiClient.get<{ users: AdminUserSummary[] }>('/admin/users');
    return res.data.users;
  },
  listAuditLogs: async (params?: { action?: string }) => {
    const res = await apiClient.get<{
      logs: AuditLogEntry[];
      integrity: ChainVerificationResult;
    }>('/admin/audit', { params });
    return res.data;
  }
};
