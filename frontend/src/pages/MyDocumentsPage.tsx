import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Download,
  Eye,
  FileUp,
  KeyRound,
  Lock,
  Share2,
  Trash2
} from 'lucide-react';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import { Alert, Badge, Button, Card, CardContent, CardHeader } from '../components/ui/UiPrimitives';
import { documentApi } from '../services/trustvaultApi';
import { VaultDocument } from '../types';
import {
  extractApiErrorMessage,
  formatBytes,
  formatDateTime,
  getShortFileType
} from '../utils/format';

export function MyDocumentsPage() {
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [viewingDoc, setViewingDoc] = useState<VaultDocument | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDocuments = async () => {
    try {
      const list = await documentApi.listOwned();
      setDocuments(list);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load your documents'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDocuments();
  }, []);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccess(null);
    setUploading(true);
    setUploadProgress(0);

    try {
      const res = await documentApi.upload(file, (pct) => setUploadProgress(pct));
      setSuccess(`"${res.document.originalFileName}" uploaded securely to MongoDB GridFS.`);
      await loadDocuments();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Document upload failed'));
    } finally {
      setUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (doc: VaultDocument) => {
    if (!window.confirm(`Permanently delete "${doc.originalFileName}" and revoke all shares?`)) {
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      await documentApi.deleteDocument(doc.id);
      setSuccess(`"${doc.originalFileName}" deleted and removed from GridFS.`);
      await loadDocuments();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to delete document'));
    }
  };

  const handleDownload = async (doc: VaultDocument) => {
    try {
      await documentApi.downloadFile(doc.id, doc.originalFileName);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to download document'));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Documents</h1>
        <p className="text-sm text-slate-500">
          Documents are private by default and stored inside MongoDB GridFS (PDF, DOCX, XLSX, TXT,
          PNG, JPG).
        </p>
      </div>

      {error && <Alert variant="error">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {/* Upload Box */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Upload Confidential Document
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Validated by extension, MIME type, and file signature. SHA-256 checksum recorded on
                upload.
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.txt,.png,.jpg,.jpeg"
                onChange={handleFileUpload}
                className="hidden"
                id="vault-file-upload"
              />
              <Button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                <FileUp className="h-4 w-4" />
                {uploading ? `Uploading (${uploadProgress}%)` : 'Select & Upload File'}
              </Button>
            </div>
          </div>

          {uploading && (
            <div className="mt-4">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-blue-600 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Documents Table */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Owned Vault Files ({documents.length})
          </h2>
          <Badge variant="navy">
            <Lock className="h-3 w-3" />
            Private by Default
          </Badge>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading your documents...</div>
          ) : documents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No documents uploaded yet. Upload a confidential file above to begin.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Document Name</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Uploaded</th>
                  <th className="px-4 py-3">Sharing Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documents.map((doc) => {
                  const shareCount = doc.activeShareCount ?? 0;
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4">
                        <p className="font-medium text-slate-900">{doc.originalFileName}</p>
                        <p className="text-xs text-slate-400">
                          SHA-256: {doc.checksum.slice(0, 14)}...
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <Badge variant="neutral">
                          {getShortFileType(doc.mimeType, doc.originalFileName)}
                        </Badge>
                      </td>
                      <td className="px-4 py-4 text-slate-600">{formatBytes(doc.fileSize)}</td>
                      <td className="px-4 py-4 text-slate-600">{formatDateTime(doc.createdAt)}</td>
                      <td className="px-4 py-4">
                        {shareCount > 0 ? (
                          <Badge variant="blue">Shared ({shareCount})</Badge>
                        ) : (
                          <Badge variant="neutral">Private</Badge>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setViewingDoc(doc)}
                            title="View Document"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownload(doc)}
                            title="Download Document"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Link to={`/documents/${doc.id}/share`}>
                            <Button size="sm" variant="primary" title="Share Document">
                              <Share2 className="h-3.5 w-3.5" />
                              Share
                            </Button>
                          </Link>
                          <Link to={`/documents/${doc.id}/access`}>
                            <Button size="sm" variant="outline" title="Manage Access">
                              <KeyRound className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                          <Link to={`/documents/${doc.id}/audit`}>
                            <Button size="sm" variant="outline" title="Document Audit Trail">
                              <Activity className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleDelete(doc)}
                            title="Delete Document"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <DocumentViewerModal
        document={viewingDoc}
        canDownload={true}
        onClose={() => setViewingDoc(null)}
      />
    </div>
  );
}
