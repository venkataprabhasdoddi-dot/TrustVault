import { useEffect, useState } from 'react';
import { Download, Eye, FileText, Lock, X } from 'lucide-react';
import { documentApi } from '../services/trustvaultApi';
import { VaultDocument } from '../types';
import { extractApiErrorMessage, formatBytes } from '../utils/format';
import { Alert, Badge, Button } from './ui/UiPrimitives';

interface DocumentViewerModalProps {
  document: VaultDocument | null;
  canDownload: boolean;
  onClose: () => void;
}

export function DocumentViewerModal({
  document: doc,
  canDownload,
  onClose
}: DocumentViewerModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!doc) return;
    let revoked = false;
    let objectUrl: string | null = null;

    const load = async () => {
      setLoading(true);
      setError(null);
      setBlobUrl(null);
      setTextContent(null);

      try {
        const blob = await documentApi.fetchViewBlob(doc.id);
        if (revoked) return;

        if (doc.mimeType === 'text/plain') {
          const text = await blob.text();
          if (!revoked) setTextContent(text);
        } else if (
          doc.mimeType === 'application/pdf' ||
          doc.mimeType.startsWith('image/')
        ) {
          objectUrl = URL.createObjectURL(blob);
          setBlobUrl(objectUrl);
        }
      } catch (err) {
        if (!revoked) {
          setError(extractApiErrorMessage(err, 'Unable to authorize or stream document'));
        }
      } finally {
        if (!revoked) setLoading(false);
      }
    };

    void load();

    return () => {
      revoked = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [doc]);

  if (!doc) return null;

  const handleDownload = async () => {
    try {
      await documentApi.downloadFile(doc.id, doc.originalFileName);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Download denied'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600/20 text-sky-400">
              <Eye className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold">{doc.originalFileName}</h3>
              <p className="text-xs text-slate-400">
                {formatBytes(doc.fileSize)} • SHA-256: {doc.checksum.slice(0, 16)}...
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={canDownload ? 'green' : 'amber'}>
              <Lock className="h-3 w-3" />
              {canDownload ? 'DOWNLOAD ALLOWED' : 'VIEW ONLY'}
            </Badge>
            {canDownload && (
              <Button size="sm" onClick={handleDownload}>
                <Download className="h-4 w-4" />
                Download
              </Button>
            )}
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label="Close document viewer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100 p-4">
          {loading && (
            <div className="flex h-full items-center justify-center text-sm text-slate-600">
              Verifying server-side authorization and streaming from GridFS...
            </div>
          )}

          {error && <Alert variant="error">{error}</Alert>}

          {!loading && !error && textContent !== null && (
            <pre className="min-h-full whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-6 font-mono text-sm text-slate-800 shadow-sm">
              {textContent}
            </pre>
          )}

          {!loading && !error && blobUrl && doc.mimeType === 'application/pdf' && (
            <iframe
              src={`${blobUrl}#toolbar=${canDownload ? 1 : 0}`}
              title={doc.originalFileName}
              className="h-full w-full rounded-xl border border-slate-200 bg-white"
            />
          )}

          {!loading && !error && blobUrl && doc.mimeType.startsWith('image/') && (
            <div className="flex h-full items-center justify-center">
              <img
                src={blobUrl}
                alt={doc.originalFileName}
                className="max-h-full max-w-full rounded-xl border border-slate-200 bg-white object-contain shadow-sm"
              />
            </div>
          )}

          {!loading &&
            !error &&
            textContent === null &&
            !blobUrl && (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center">
                <FileText className="mb-3 h-12 w-12 text-blue-600" />
                <h4 className="text-lg font-semibold text-slate-900">
                  Authorized Stream Verified ({doc.originalFileName})
                </h4>
                <p className="mt-2 max-w-md text-sm text-slate-600">
                  Office binary formats (DOCX/XLSX) are not rendered as active inline browser scripts
                  to prevent XSS. Access was verified server-side and recorded in the audit ledger.
                </p>
                {canDownload && (
                  <Button className="mt-4" onClick={handleDownload}>
                    <Download className="h-4 w-4" />
                    Download Authenticated Copy
                  </Button>
                )}
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
