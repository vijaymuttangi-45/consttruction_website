import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/common/Button';
import { Logo } from '@/components/common/Logo';
import { isSupabaseConfigured, supabase } from '@/integrations/supabase/client';

export function ClientRegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  const register = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!isSupabaseConfigured) {
      setError('Supabase is not configured. Contact your project administrator.');
      return;
    }
    setSaving(true);
    try {
      const { data: registrationEnabled, error: migrationCheckError } = await supabase.rpc('client_registration_enabled');
      if (migrationCheckError) {
        if (migrationCheckError.code === 'PGRST202') {
          throw new Error('Client portal setup is not installed yet. Ask your administrator to apply migration 006 before registering clients.');
        }
        throw migrationCheckError;
      }
      if (!registrationEnabled) throw new Error('Client registration is not enabled for this project.');
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: { full_name: name.trim(), account_type: 'client' },
        },
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        navigate('/client', { replace: true });
        return;
      } else {
        setMessage(`A confirmation link was sent to ${email.trim()}. Confirm your address before signing in.`);
      }
      toast.success('Client account registration submitted.');
    } catch (cause) {
      setError((cause as Error).message);
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Link to="/"><Logo size="lg" /></Link></div>
        <div className="bt-card p-8">
          {message ? <div className="text-center"><CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" /><h1 className="mt-4 text-2xl font-extrabold">Client account requested</h1><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{message}</p><p className="mt-3 text-sm text-slate-600 dark:text-slate-300">A BuildTrack company administrator must grant project access before project details are visible.</p><Link className="mt-6 inline-block font-semibold text-accent-600 hover:underline" to="/login">Go to login</Link></div> : <>
            <h1 className="text-2xl font-extrabold text-navy-900 dark:text-white">Create client account</h1>
            <p className="mt-1 text-sm text-slate-500">A company administrator must grant access to specific projects.</p>
            {error && <div role="alert" className="mt-4 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
            <form className="mt-6 space-y-4" onSubmit={register}>
              <label className="block"><span className="bt-label">Full name</span><input required minLength={2} className="bt-input" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
              <label className="block"><span className="bt-label">Email</span><input required type="email" autoComplete="email" className="bt-input" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
              <label className="block"><span className="bt-label">Password</span><input required type="password" minLength={6} autoComplete="new-password" className="bt-input" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
              <Button type="submit" variant="accent" loading={saving} className="w-full">Register as client</Button>
            </form>
            <p className="mt-5 text-center text-sm text-slate-500">Already have an account? <Link to="/login" className="font-semibold text-accent-600 hover:underline">Sign in</Link></p>
          </>}
        </div>
      </div>
    </div>
  );
}
