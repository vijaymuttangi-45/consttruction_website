import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import { Logo } from '@/components/common/Logo';
import { Button } from '@/components/common/Button';

const registerSchema = z
  .object({
    fullName: z.string().min(2, 'Full name is required'),
    companyName: z.string().min(2, 'Company name is required'),
    email: z.string().email('Enter a valid email address'),
    phone: z.string().min(8, 'Enter a valid phone number'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string(),
    terms: z.boolean().refine((v) => v === true, 'You must accept the Terms & Conditions'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const [showPwd, setShowPwd] = useState(false);
  const [verificationSent, setVerificationSent] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { terms: false },
  });

  const onSubmit = async (values: RegisterValues) => {
    setAuthError(null);
    if (!isSupabaseConfigured) {
      setAuthError('Supabase credentials are missing. Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local.');
      return;
    }

    const redirectTo = `${window.location.origin}/login`;
    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo: redirectTo,
        data: {
          full_name: values.fullName,
          company_name: values.companyName,
          phone: values.phone,
        },
      },
    });

    if (error) {
      setAuthError(error.message);
      toast.error(error.message);
      return;
    }

    if (data.session) {
      toast.success('Account & company workspace created!');
      navigate('/dashboard', { replace: true });
    } else {
      setVerificationSent(values.email);
      toast.success('Verification email sent! Please verify your inbox.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 via-white to-navy-50 px-4 py-12 dark:from-slate-950 dark:via-slate-900 dark:to-navy-950">
      <div className="w-full max-w-lg">
        <div className="mb-8 flex justify-center">
          <Link to="/">
            <Logo size="lg" />
          </Link>
        </div>

        <div className="bt-card p-8">
          {verificationSent ? (
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h1 className="mt-4 text-2xl font-extrabold text-navy-900 dark:text-white">Verify Your Email</h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                We sent a confirmation link to <strong>{verificationSent}</strong>. Click the link in your inbox to activate your administrator account and company workspace.
              </p>
              <Button variant="primary" className="mt-6 w-full" onClick={() => navigate('/login')}>
                Go to Login
              </Button>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-extrabold text-navy-900 dark:text-white">Create Your Company Account</h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Register as company Administrator and start tracking your projects.
              </p>

              {authError && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="bt-label">Full Name</label>
                    <input type="text" {...register('fullName')} placeholder="Vijay Kumar" className="bt-input" />
                    {errors.fullName && <p className="mt-1 text-xs text-rose-600">{errors.fullName.message}</p>}
                  </div>
                  <div>
                    <label className="bt-label">Company Name</label>
                    <input type="text" {...register('companyName')} placeholder="Surya Infra Pvt Ltd" className="bt-input" />
                    {errors.companyName && <p className="mt-1 text-xs text-rose-600">{errors.companyName.message}</p>}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="bt-label">Email Address</label>
                    <input type="email" {...register('email')} placeholder="admin@suryainfra.in" className="bt-input" />
                    {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
                  </div>
                  <div>
                    <label className="bt-label">Phone Number</label>
                    <input type="tel" {...register('phone')} placeholder="+91 98450 12345" className="bt-input" />
                    {errors.phone && <p className="mt-1 text-xs text-rose-600">{errors.phone.message}</p>}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="bt-label">Password</label>
                    <div className="relative">
                      <input
                        type={showPwd ? 'text' : 'password'}
                        {...register('password')}
                        placeholder="Min 6 characters"
                        className="bt-input pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((s) => !s)}
                        className="absolute right-3 top-2.5 text-slate-400"
                        aria-label="Toggle password visibility"
                      >
                        {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>}
                  </div>
                  <div>
                    <label className="bt-label">Confirm Password</label>
                    <input
                      type={showPwd ? 'text' : 'password'}
                      {...register('confirmPassword')}
                      placeholder="Re-enter password"
                      className="bt-input"
                    />
                    {errors.confirmPassword && <p className="mt-1 text-xs text-rose-600">{errors.confirmPassword.message}</p>}
                  </div>
                </div>

                <div>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <input type="checkbox" {...register('terms')} className="rounded border-slate-300" />
                    I accept the BUILDTRACK Terms & Conditions and Data Isolation Policy.
                  </label>
                  {errors.terms && <p className="mt-1 text-xs text-rose-600">{errors.terms.message}</p>}
                </div>

                <Button type="submit" variant="accent" size="lg" loading={isSubmitting} className="w-full">
                  Create Account
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Already registered?{' '}
                <Link to="/login" className="font-semibold text-navy-700 hover:underline dark:text-accent-400">
                  Sign in here
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
