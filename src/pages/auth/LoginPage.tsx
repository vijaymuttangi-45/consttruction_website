import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, AlertCircle, Lock, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Logo } from '@/components/common/Logo';
import { Button } from '@/components/common/Button';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  rememberMe: z.boolean().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [emailConfirmationRequired, setEmailConfirmationRequired] = useState(false);
  const [resendingConfirmation, setResendingConfirmation] = useState(false);
  const navigate = useNavigate();
  const { session } = useAuth();

  useEffect(() => {
    if (session) {
      navigate(session.user.user_metadata?.account_type === 'client' ? '/client' : '/dashboard', { replace: true });
    }
  }, [session, navigate]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: localStorage.getItem('buildtrack-remember-email') || '',
      password: '',
      rememberMe: Boolean(localStorage.getItem('buildtrack-remember-email')),
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setAuthError(null);
    setEmailConfirmationRequired(false);
    if (!isSupabaseConfigured) {
      setAuthError('Supabase credentials are missing. Please configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your .env.local file.');
      return;
    }

    if (values.rememberMe) {
      localStorage.setItem('buildtrack-remember-email', values.email);
    } else {
      localStorage.removeItem('buildtrack-remember-email');
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      const authErrorCode = 'code' in error ? String(error.code || '') : '';
      const isEmailNotConfirmed =
        authErrorCode === 'email_not_confirmed' ||
        /email (is )?not confirmed/i.test(error.message) ||
        /email not confirmed/i.test(error.message);

      if (isEmailNotConfirmed) {
        setEmailConfirmationRequired(true);
        setAuthError('Your email address has not been confirmed yet. Open the confirmation link in your inbox, then try signing in again.');
        toast.error('Please confirm your email address first.');
      } else {
        setAuthError(error.message);
        toast.error(error.message);
      }
      return;
    }

    toast.success('Welcome back to BUILDTRACK!');
    navigate(data.user.user_metadata?.account_type === 'client' ? '/client' : '/dashboard', { replace: true });
  };

  const resendConfirmationEmail = async (email: string) => {
    setResendingConfirmation(true);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
    });
    setResendingConfirmation(false);

    if (error) {
      setAuthError(error.message);
      toast.error(error.message);
      return;
    }

    setAuthError('A new confirmation email has been sent. Check your inbox and spam folder.');
    toast.success('Confirmation email sent');
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 via-white to-navy-50 px-4 py-12 dark:from-slate-950 dark:via-slate-900 dark:to-navy-950">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link to="/">
            <Logo size="lg" />
          </Link>
        </div>

        <div className="bt-card p-8">
          <h1 className="text-2xl font-extrabold text-navy-900 dark:text-white">Welcome Back</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Sign in to manage your construction sites, teams, and budgets.
          </p>

          {!isSupabaseConfigured && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Supabase environment variables are not configured yet. Copy <code>.env.example</code> to <code>.env.local</code> and add your Supabase URL and publishable key.
              </span>
            </div>
          )}

          {authError && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authError}</span>
              </div>
              {emailConfirmationRequired && (
                <button
                  type="button"
                  disabled={resendingConfirmation}
                  onClick={() => resendConfirmationEmail(watch('email'))}
                  className="mt-3 font-bold underline underline-offset-2 disabled:opacity-60"
                >
                  {resendingConfirmation ? 'Sending confirmation email...' : 'Resend confirmation email'}
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            <div>
              <label className="bt-label">Email Address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  {...register('email')}
                  placeholder="engineer@company.in"
                  className="bt-input pl-9"
                />
              </div>
              {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
            </div>

            <div>
              <label className="bt-label">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  {...register('password')}
                  placeholder="••••••••"
                  className="bt-input pl-9 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>}
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex cursor-pointer items-center gap-2 text-slate-600 dark:text-slate-300">
                <input type="checkbox" {...register('rememberMe')} className="rounded border-slate-300 text-navy-900 focus:ring-navy-600" />
                Remember me
              </label>
              <Link to="/forgot-password" className="font-semibold text-accent-600 hover:text-accent-700">
                Forgot password?
              </Link>
            </div>

            <Button type="submit" variant="primary" size="lg" loading={isSubmitting} className="w-full">
              Login
            </Button>
          </form>


          <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
            New to BUILDTRACK?{' '}
            <Link to="/register" className="font-semibold text-accent-600 hover:text-accent-700">
              Create Company Account
            </Link>
          </p>
          <p className="mt-2 text-center text-sm text-slate-500 dark:text-slate-400">
            Client access?{' '}
            <Link to="/client/register" className="font-semibold text-accent-600 hover:text-accent-700">
              Create a client account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
