import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export function ProtectedRoute() {
  const { session, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-navy-800 dark:text-accent-500" />
        <p className="text-sm font-medium text-slate-500">Restoring BuildTrack session...</p>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (session.user.user_metadata?.account_type === 'client') {
    return <Navigate to="/client" replace />;
  }

  return <Outlet />;
}
