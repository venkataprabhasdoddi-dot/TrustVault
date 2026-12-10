import { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import { Alert, Badge, Card, CardContent, CardHeader } from '../components/ui/UiPrimitives';
import { adminApi } from '../services/trustvaultApi';
import { AdminUserSummary, AuditLogEntry, ChainVerificationResult } from '../types';
import { extractApiErrorMessage, formatDateTime } from '../utils/format';

export function AdminDashboardPage() {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [integrity, setIntegrity] = useState<ChainVerificationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadAdminData = async () => {
      try {
        const [usersData, auditData] = await Promise.all([
          adminApi.listUsers(),
          adminApi.listAuditLogs()
        ]);
        setUsers(usersData);
        setLogs(auditData.logs);
        setIntegrity(auditData.integrity);
      } catch (err) {
        setError(extractApiErrorMessage(err, 'Failed to load admin overview'));
      } finally {
        setLoading(false);
      }
    };
    void loadAdminData();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Security Console</h1>
        <p className="text-sm text-slate-500">
          Platform-wide user inventory, global security events, and full SHA-256 chain integrity.
        </p>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {/* Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">Registered Users</p>
              <p className="mt-1 text-3xl font-bold text-slate-900">
                {loading ? '—' : users.length}
              </p>
            </div>
            <Users className="h-6 w-6 text-blue-600" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">Total Audit Events</p>
              <p className="mt-1 text-3xl font-bold text-slate-900">
                {loading ? '—' : integrity?.totalEntries ?? logs.length}
              </p>
            </div>
            <ShieldCheck className="h-6 w-6 text-sky-600" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">Chain Integrity</p>
              <div className="mt-2">
                {integrity ? (
                  integrity.valid ? (
                    <Badge variant="green">VERIFIED</Badge>
                  ) : (
                    <Badge variant="red">COMPROMISED</Badge>
                  )
                ) : (
                  '—'
                )}
              </div>
            </div>
            {integrity?.valid === false ? (
              <ShieldAlert className="h-6 w-6 text-red-600" />
            ) : (
              <ShieldCheck className="h-6 w-6 text-emerald-600" />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Users Overview */}
      <Card>
        <CardHeader>
          <h2 className="text-base font-semibold text-slate-900">User Overview</h2>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Documents</th>
                <th className="px-4 py-3">Active Shares</th>
                <th className="px-4 py-3">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-6 py-3.5">
                    <p className="font-medium text-slate-900">{u.name}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant={u.role === 'admin' ? 'navy' : 'neutral'}>
                      {u.role.toUpperCase()}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant={u.isActive ? 'green' : 'red'}>
                      {u.isActive ? 'ACTIVE' : 'DISABLED'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5 text-slate-700">{u.documentCount}</td>
                  <td className="px-4 py-3.5 text-slate-700">{u.activeShareCount}</td>
                  <td className="px-4 py-3.5 text-xs text-slate-500">
                    {formatDateTime(u.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Global Security Events */}
      <Card>
        <CardHeader>
          <h2 className="text-base font-semibold text-slate-900">Global Audit Events</h2>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Seq</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Entry Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.slice(0, 50).map((log) => (
                <tr key={log._id}>
                  <td className="px-4 py-3 font-mono text-xs">#{log.sequenceNumber}</td>
                  <td className="px-4 py-3">
                    {typeof log.actorId === 'object' ? log.actorId.email : log.actorId}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="blue">{log.action}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    {log.documentId && typeof log.documentId === 'object'
                      ? log.documentId.originalFileName
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {formatDateTime(log.timestamp)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {log.entryHash.slice(0, 16)}...
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
