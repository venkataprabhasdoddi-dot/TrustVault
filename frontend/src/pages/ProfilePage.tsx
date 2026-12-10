import { useNavigate } from 'react-router-dom';
import { LogOut, Mail, Shield, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, Card, CardContent, CardHeader } from '../components/ui/UiPrimitives';
import { formatDateTime } from '../utils/format';

export function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Account Profile</h1>
        <p className="text-sm text-slate-500">
          Identity attributes, role privileges, and active HttpOnly session control.
        </p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-600 text-white">
              <UserIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">{user.name}</h2>
              <p className="text-xs text-slate-500">ID: {user.id}</p>
            </div>
          </div>
          <Badge variant={user.role === 'admin' ? 'navy' : 'blue'}>
            {user.role.toUpperCase()}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-4 text-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                <Mail className="h-3.5 w-3.5" />
                Email Address
              </p>
              <p className="mt-1 font-medium text-slate-900">{user.email}</p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                <Shield className="h-3.5 w-3.5" />
                Account Status
              </p>
              <p className="mt-1 font-medium text-emerald-700">
                {user.isActive ? 'Active & Verified' : 'Disabled'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Created At</p>
              <p className="mt-1 font-medium text-slate-900">{formatDateTime(user.createdAt)}</p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Last Updated</p>
              <p className="mt-1 font-medium text-slate-900">{formatDateTime(user.updatedAt)}</p>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Signing out revokes your server-side MongoDB session token immediately.
            </p>
            <Button variant="danger" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
