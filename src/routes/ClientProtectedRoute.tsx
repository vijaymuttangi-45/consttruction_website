import { Navigate, Outlet } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export function ClientProtectedRoute() {
  const { session, loading } = useAuth();

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950"><Loader2 className="h-8 w-8 animate-spin text-accent-500" /></div>;
  }
  if (!session) return <Navigate to="/login" replace />;
  if (session.user.user_metadata?.account_type !== 'client') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
