import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  FileText,
  Lock,
  Share2,
  ShieldCheck,
  ShieldAlert,
  Users
} from 'lucide-react';
import { auditApi, documentApi } from '../services/trustvaultApi';
import { AuditLogEntry, ChainVerificationResult, SharedWithMeItem, VaultDocument } from '../types';
import { extractApiErrorMessage, formatDateTime } from '../utils/format';
import { Alert, Badge, Button, Card, CardContent, CardHeader } from '../components/ui/UiPrimitives';

export function DashboardPage() {
  const [ownedDocs, setOwnedDocs] = useState<VaultDocument[]>([]);
  const [sharedDocs, setSharedDocs] = useState<SharedWithMeItem[]>([]);
  const [recentLogs, setRecentLogs] = useState<AuditLogEntry[]>([]);
  const [integrity, setIntegrity] = useState<ChainVerificationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const [owned, shared, audit] = await Promise.all([
          documentApi.listOwned(),
          documentApi.listShared(),
          auditApi.getMyLogs()
        ]);
        setOwnedDocs(owned);
        setSharedDocs(shared);
        setRecentLogs(audit.logs.slice(0, 8));
        setIntegrity(audit.integrity);
      } catch (err) {
        setError(extractApiErrorMessage(err, 'Failed to load dashboard overview'));
      } finally {
        setLoading(false);
      }
    };
    void loadDashboard();
  }, []);

  const activelySharedCount = ownedDocs.filter((d) => (d.activeShareCount ?? 0) > 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Security Dashboard</h1>
          <p className="text-sm text-slate-500">
            Real-time overview of encrypted vault documents, active shares, and audit chain status.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/documents">
            <Button>Upload Document</Button>
          </Link>
          <Link to="/share">
            <Button variant="outline">Share Access</Button>
          </Link>
        </div>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Uploaded
              </p>
              <p className="mt-1 text-3xl font-bold text-slate-900">
                {loading ? '—' : ownedDocs.length}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <FileText className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Shared Documents
              </p>
              <p className="mt-1 text-3xl font-bold text-slate-900">
                {loading ? '—' : activelySharedCount}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Share2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Shared With Me
              </p>
              <p className="mt-1 text-3xl font-bold text-slate-900">
                {loading ? '—' : sharedDocs.length}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Audit Chain
              </p>
              <div className="mt-2">
                {integrity ? (
                  integrity.valid ? (
                    <Badge variant="green">VERIFIED ({integrity.verifiedEntries})</Badge>
                  ) : (
                    <Badge variant="red">TAMPER DETECTED</Badge>
                  )
                ) : (
                  <span className="text-sm text-slate-400">Checking...</span>
                )}
              </div>
            </div>
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                integrity?.valid === false
                  ? 'bg-red-50 text-red-600'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              {integrity?.valid === false ? (
                <ShieldAlert className="h-5 w-5" />
              ) : (
                <ShieldCheck className="h-5 w-5" />
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Activities */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-semibold text-slate-900">Recent Security Activity</h2>
            </div>
            <Link to="/audit" className="text-xs font-semibold text-blue-600 hover:underline">
              View Full Ledger
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {recentLogs.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">No recorded events yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentLogs.map((log) => {
                  const docName =
                    log.documentId && typeof log.documentId === 'object'
                      ? log.documentId.originalFileName
                      : 'Account Event';
                  return (
                    <div
                      key={log._id}
                      className="flex items-center justify-between px-6 py-3.5 text-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Badge variant="blue">#{log.sequenceNumber}</Badge>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate">
                            {log.action} — {docName}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            Hash: {log.entryHash.slice(0, 20)}...
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs text-slate-500">
                        {formatDateTime(log.timestamp)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Security Overview Panel */}
        <Card className="bg-[#0B132B] text-white border-slate-800">
          <CardHeader className="border-slate-800">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-sky-400" />
              <h2 className="text-base font-semibold">Security Posture</h2>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-900/90 p-3.5 border border-slate-800">
              <p className="text-xs font-semibold text-sky-400">FILE STORAGE</p>
              <p className="mt-1 text-slate-300">
                MongoDB GridFS (<code className="text-sky-300">trustvault_files</code>) with SHA-256
                checksums and zero public URLs.
              </p>
            </div>
            <div className="rounded-lg bg-slate-900/90 p-3.5 border border-slate-800">
              <p className="text-xs font-semibold text-sky-400">AUTHORIZATION</p>
              <p className="mt-1 text-slate-300">
                Live server-side PermissionService checks on every request with immediate
                revocation.
              </p>
            </div>
            <div className="rounded-lg bg-slate-900/90 p-3.5 border border-slate-800">
              <p className="text-xs font-semibold text-sky-400">AUDIT LEDGER</p>
              <p className="mt-1 text-slate-300">
                {integrity?.valid
                  ? `All ${integrity.verifiedEntries} entries verified against genesis SHA-256 chain.`
                  : integrity?.reason || 'Verifying hash chain...'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
