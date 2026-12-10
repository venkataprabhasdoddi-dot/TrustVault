import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { RefreshCw, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input
} from '../components/ui/UiPrimitives';
import { auditApi } from '../services/trustvaultApi';
import { AuditLogEntry, ChainVerificationResult } from '../types';
import { extractApiErrorMessage, formatDateTime } from '../utils/format';

export function AuditLogsPage() {
  const { id: documentId } = useParams<{ id: string }>();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [integrity, setIntegrity] = useState<ChainVerificationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('ALL');

  const loadAudit = async () => {
    setError(null);
    setLoading(true);
    try {
      const data = documentId
        ? await auditApi.getDocumentLogs(documentId)
        : await auditApi.getMyLogs();
      setLogs(data.logs);
      setIntegrity(data.integrity);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to fetch audit logs'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAudit();
  }, [documentId]);

  const handleVerify = async () => {
    setVerifying(true);
    setError(null);
    try {
      if (documentId) {
        const verification = await auditApi.verifyDocument(documentId);
        setIntegrity(verification);
      } else {
        const data = await auditApi.getMyLogs();
        setLogs(data.logs);
        setIntegrity(data.integrity);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to verify hash chain'));
    } finally {
      setVerifying(false);
    }
  };

  const filteredLogs = useMemo(() => {
    return logs.filter((entry) => {
      if (actionFilter !== 'ALL' && entry.action !== actionFilter) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const actor =
        typeof entry.actorId === 'object'
          ? `${entry.actorId.name} ${entry.actorId.email}`.toLowerCase()
          : '';
      const docName =
        entry.documentId && typeof entry.documentId === 'object'
          ? entry.documentId.originalFileName.toLowerCase()
          : '';
      const target =
        entry.targetUserId && typeof entry.targetUserId === 'object'
          ? `${entry.targetUserId.name} ${entry.targetUserId.email}`.toLowerCase()
          : '';
      return (
        actor.includes(q) ||
        docName.includes(q) ||
        target.includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.entryHash.toLowerCase().includes(q)
      );
    });
  }, [logs, search, actionFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {documentId ? 'Document Audit Trail' : 'Audit Logs'}
          </h1>
          <p className="text-sm text-slate-500">
            Append-only SHA-256 hash-chained security ledger. Entries cannot be edited or deleted.
          </p>
        </div>
        <Button onClick={handleVerify} disabled={verifying}>
          <RefreshCw className={`h-4 w-4 ${verifying ? 'animate-spin' : ''}`} />
          Verify Hash Chain
        </Button>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {/* Integrity Banner */}
      {integrity && (
        <Card
          className={
            integrity.valid
              ? 'border-emerald-200 bg-emerald-50/70'
              : 'border-red-300 bg-red-50'
          }
        >
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              {integrity.valid ? (
                <ShieldCheck className="h-7 w-7 text-emerald-600 shrink-0" />
              ) : (
                <ShieldAlert className="h-7 w-7 text-red-600 shrink-0" />
              )}
              <div>
                <p className="font-semibold text-slate-900">
                  {integrity.valid
                    ? 'Cryptographic Hash Chain Integrity Verified'
                    : 'TAMPER OR SEQUENCE GAP DETECTED'}
                </p>
                <p className="text-xs text-slate-600">
                  {integrity.valid
                    ? `${integrity.verifiedEntries} of ${integrity.totalEntries} sequential entries verified against genesis SHA-256 chain.`
                    : integrity.reason}
                </p>
              </div>
            </div>
            <Badge variant={integrity.valid ? 'green' : 'red'}>
              {integrity.valid ? 'INTACT' : `BROKEN AT #${integrity.firstBrokenSequence ?? '?'}`}
            </Badge>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, document, target user, or hash..."
              className="pl-9"
            />
          </div>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800"
          >
            <option value="ALL">All Actions</option>
            <option value="REGISTER">REGISTER</option>
            <option value="LOGIN">LOGIN</option>
            <option value="LOGOUT">LOGOUT</option>
            <option value="UPLOAD">UPLOAD</option>
            <option value="SHARE">SHARE</option>
            <option value="VIEW">VIEW</option>
            <option value="DOWNLOAD">DOWNLOAD</option>
            <option value="REVOKE">REVOKE</option>
            <option value="DELETE">DELETE</option>
          </select>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading audit ledger...</div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No matching audit entries found.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Seq</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Target User</th>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Entry Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => {
                  const actorName =
                    typeof log.actorId === 'object' ? log.actorId.email : log.actorId;
                  const docName =
                    log.documentId && typeof log.documentId === 'object'
                      ? log.documentId.originalFileName
                      : '—';
                  const targetName =
                    log.targetUserId && typeof log.targetUserId === 'object'
                      ? log.targetUserId.email
                      : '—';
                  return (
                    <tr key={log._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                        #{log.sequenceNumber}
                      </td>
                      <td className="px-4 py-3 text-slate-800">{actorName}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            log.action === 'REVOKE' || log.action === 'DELETE'
                              ? 'red'
                              : log.action === 'SHARE' || log.action === 'UPLOAD'
                              ? 'blue'
                              : 'neutral'
                          }
                        >
                          {log.action}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{docName}</td>
                      <td className="px-4 py-3 text-slate-600">{targetName}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(log.timestamp)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">
                        {log.entryHash.slice(0, 16)}...
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
