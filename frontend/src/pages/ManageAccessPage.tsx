import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { KeyRound, ShieldOff } from 'lucide-react';
import { Alert, Badge, Button, Card, CardContent, CardHeader } from '../components/ui/UiPrimitives';
import { documentApi, shareApi } from '../services/trustvaultApi';
import { DocumentShareRecord, SharePermission, VaultDocument } from '../types';
import { extractApiErrorMessage, formatDateTime } from '../utils/format';

export function ManageAccessPage() {
  const { id: paramDocId } = useParams<{ id: string }>();
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>(paramDocId || '');
  const [shares, setShares] = useState<DocumentShareRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const loadDocs = async () => {
      try {
        const docs = await documentApi.listOwned();
        setDocuments(docs);
        if (paramDocId) {
          setSelectedDocId(paramDocId);
        } else if (docs.length > 0 && !selectedDocId) {
          setSelectedDocId(docs[0].id);
        }
      } catch (err) {
        setError(extractApiErrorMessage(err, 'Failed to load owned documents'));
      } finally {
        setLoading(false);
      }
    };
    void loadDocs();
  }, [paramDocId]);

  const loadShares = async (docId: string) => {
    if (!docId) {
      setShares([]);
      return;
    }
    try {
      const list = await shareApi.listDocumentShares(docId);
      setShares(list);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load share records'));
    }
  };

  useEffect(() => {
    if (selectedDocId) {
      void loadShares(selectedDocId);
    }
  }, [selectedDocId]);

  const handlePermissionChange = async (shareId: string, permission: SharePermission) => {
    setError(null);
    setSuccess(null);
    try {
      await shareApi.updatePermission(shareId, permission);
      setSuccess(`Updated permission to ${permission}.`);
      await loadShares(selectedDocId);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to update permission'));
    }
  };

  const handleRevoke = async (share: DocumentShareRecord) => {
    setError(null);
    setSuccess(null);
    try {
      await shareApi.revokeShare(share.id);
      setSuccess(`Immediately revoked access for ${share.sharedWithUser.email}.`);
      await loadShares(selectedDocId);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to revoke access'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manage Access</h1>
          <p className="text-sm text-slate-500">
            Update recipient permissions or revoke access immediately across all endpoints.
          </p>
        </div>
        {selectedDocId && (
          <Link to={`/documents/${selectedDocId}/share`}>
            <Button>Share With Another User</Button>
          </Link>
        )}
      </div>

      {error && <Alert variant="error">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-semibold text-slate-900">Document Access Control List</h2>
          </div>
          <select
            value={selectedDocId}
            onChange={(e) => setSelectedDocId(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            {documents.length === 0 && <option value="">No owned documents</option>}
            {documents.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.originalFileName}
              </option>
            ))}
          </select>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading access records...</div>
          ) : shares.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No share records found for this document. It is currently private to you.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Recipient</th>
                  <th className="px-4 py-3">Permission</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Shared Date</th>
                  <th className="px-6 py-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shares.map((share) => (
                  <tr key={share.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      <p className="font-medium text-slate-900">{share.sharedWithUser.name}</p>
                      <p className="text-xs text-slate-500">{share.sharedWithUser.email}</p>
                    </td>
                    <td className="px-4 py-4">
                      {share.status === 'ACTIVE' ? (
                        <select
                          value={share.permission}
                          onChange={(e) =>
                            handlePermissionChange(share.id, e.target.value as SharePermission)
                          }
                          className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800"
                        >
                          <option value="VIEW">VIEW</option>
                          <option value="DOWNLOAD">DOWNLOAD</option>
                        </select>
                      ) : (
                        <Badge variant="neutral">{share.permission}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      {share.status === 'ACTIVE' ? (
                        <Badge variant="green">ACTIVE</Badge>
                      ) : (
                        <Badge variant="red">REVOKED</Badge>
                      )}
                    </td>
                    <td className="px-4 py-4 text-slate-600">
                      <p>{formatDateTime(share.createdAt)}</p>
                      {share.revokedAt && (
                        <p className="text-xs text-red-600">
                          Revoked: {formatDateTime(share.revokedAt)}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {share.status === 'ACTIVE' ? (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleRevoke(share)}
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          Revoke Access
                        </Button>
                      ) : (
                        <span className="text-xs font-medium text-slate-400">Access Terminated</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
