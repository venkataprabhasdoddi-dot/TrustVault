import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Shield } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext';
import { Alert, Button, Card, CardContent, Input, Label } from '../components/ui/UiPrimitives';
import { extractApiErrorMessage } from '../utils/format';

const loginFormSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required')
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { registeredEmail?: string } | null;
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: state?.registeredEmail || ''
    }
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await login(values.email, values.password);
      navigate('/dashboard');
    } catch (err) {
      setServerError(extractApiErrorMessage(err, 'Invalid email or password'));
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#070D1F] px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link to="/" className="inline-flex items-center gap-2.5 text-white">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 shadow-lg shadow-blue-600/30">
              <Shield className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight">TrustVault</span>
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-white">Sign in to TrustVault</h1>
          <p className="mt-1 text-sm text-slate-400">
            Sessions are authenticated via HttpOnly cookies and tracked in the audit ledger.
          </p>
        </div>

        <Card className="border-slate-800 bg-white">
          <CardContent className="p-6 sm:p-8">
            {state?.registeredEmail && !serverError && (
              <Alert variant="success" className="mb-5">
                Registration successful. Sign in with your credentials to open your vault.
              </Alert>
            )}

            {serverError && (
              <Alert variant="error" className="mb-5">
                {serverError}
              </Alert>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="alice@company.com"
                  {...register('email')}
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  {...register('password')}
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                <LogIn className="h-4 w-4" />
                {isSubmitting ? 'Authenticating...' : 'Sign In'}
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-600">
              Need an account?{' '}
              <Link to="/register" className="font-semibold text-blue-600 hover:underline">
                Register now
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
