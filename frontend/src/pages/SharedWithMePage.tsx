import { useEffect, useState } from 'react';
import { Download, Eye, Lock } from 'lucide-react';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import { Alert, Badge, Button, Card, CardContent, CardHeader } from '../components/ui/UiPrimitives';
import { documentApi } from '../services/trustvaultApi';
import { SharedWithMeItem } from '../types';
import { extractApiErrorMessage, formatBytes, formatDateTime } from '../utils/format';

export function SharedWithMePage() {
  const [items, setItems] = useState<SharedWithMeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<SharedWithMeItem | null>(null);

  const loadShared = async () => {
    try {
      const data = await documentApi.listShared();
      setItems(data);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load shared documents'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadShared();
  }, []);

  const handleDownload = async (item: SharedWithMeItem) => {
    setError(null);
    try {
      await documentApi.downloadFile(item.document.id, item.document.originalFileName);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Download denied by server'));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Shared With Me</h1>
        <p className="text-sm text-slate-500">
          Every access attempt verifies live share status and permission level on the server.
        </p>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Active Shared Documents ({items.length})
          </h2>
          <Badge variant="blue">Live Server Authorization</Badge>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading shared documents...</div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No active documents are currently shared with your account.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Document Name</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Permission</th>
                  <th className="px-4 py-3">Shared Date</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.shareId} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      <p className="font-medium text-slate-900">{item.document.originalFileName}</p>
                      <p className="text-xs text-slate-500">{formatBytes(item.document.fileSize)}</p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-800">{item.owner.name}</p>
                      <p className="text-xs text-slate-500">{item.owner.email}</p>
                    </td>
                    <td className="px-4 py-4">
                      {item.permission === 'DOWNLOAD' ? (
                        <Badge variant="green">DOWNLOAD</Badge>
                      ) : (
                        <Badge variant="amber">
                          <Lock className="h-3 w-3" />
                          VIEW ONLY
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-4 text-slate-600">{formatDateTime(item.sharedAt)}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelected(item)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Button>
                        {item.permission === 'DOWNLOAD' && (
                          <Button
                            size="sm"
                            onClick={() => handleDownload(item)}
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <DocumentViewerModal
        document={selected?.document ?? null}
        canDownload={selected?.permission === 'DOWNLOAD'}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
