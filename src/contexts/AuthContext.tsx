import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { toast } from 'sonner';
import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import type { Company, CompanyMember, Profile, UserRole } from '@/types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  memberships: CompanyMember[];
  activeCompany: Company | null;
  activeRole: UserRole | null;
  loading: boolean;
  switchCompany: (companyId: string) => Promise<void>;
  refreshAuthData: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

interface OfflineMembershipCache {
  user_id: string;
  company_id: string;
  company_name: string;
  role: UserRole;
}

function isUserRole(value: unknown): value is UserRole {
  return value === 'admin' || value === 'project_manager' || value === 'site_engineer' || value === 'supervisor';
}

function getOfflineMemberships(userId: string): CompanyMember[] {
  try {
    const stored = localStorage.getItem('buildtrack-offline-memberships');
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is OfflineMembershipCache => Boolean(
        entry
        && typeof entry === 'object'
        && 'user_id' in entry
        && entry.user_id === userId
        && typeof entry.company_id === 'string'
        && typeof entry.company_name === 'string'
        && isUserRole(entry.role)
      ))
      .map((entry) => ({
        id: `offline-${entry.company_id}`,
        user_id: entry.user_id,
        company_id: entry.company_id,
        role: entry.role,
        is_active: true,
        created_at: '',
        company: {
          id: entry.company_id,
          name: entry.company_name,
          address: null,
          phone: null,
          email: null,
          gst_number: null,
          logo_url: null,
          created_by: null,
          created_at: '',
          updated_at: '',
        },
      }));
  } catch {
    return [];
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [memberships, setMemberships] = useState<CompanyMember[]>([]);
  const [activeCompanyId, setActiveCompanyId] = useState<string | null>(() =>
    localStorage.getItem('buildtrack-active-company')
  );
  const [loading, setLoading] = useState(true);

  const loadUserContext = useCallback(
    async (currentUser: User | null) => {
      if (!currentUser || !isSupabaseConfigured) {
        setProfile(null);
        setMemberships([]);
        setLoading(false);
        return;
      }

      try {
        const profileResult = await supabase
          .from('profiles')
          .select('*')
          .eq('id', currentUser.id)
          .maybeSingle();
        if (profileResult.error) throw profileResult.error;
        let prof = profileResult.data;

        const membershipsResult = await supabase
          .from('company_members')
          .select('*, company:companies(*)')
          .eq('user_id', currentUser.id)
          .eq('is_active', true)
          .order('created_at', { ascending: true });
        if (membershipsResult.error) throw membershipsResult.error;
        let mems = membershipsResult.data ?? [];

        if (mems.length === 0) {
          const meta = currentUser.user_metadata || {};
          if (meta.account_type === 'client') {
            setProfile((prof as Profile) || null);
            setMemberships([]);
            setActiveCompanyId(null);
            localStorage.removeItem('buildtrack-active-company');
            localStorage.removeItem('buildtrack-offline-memberships');
            return;
          }

          const { error: ensureError } = await supabase.rpc('ensure_user_company', {
            p_company_name: meta.company_name || null,
            p_full_name: meta.full_name || null,
            p_phone: meta.phone || null,
          });
          if (ensureError) throw ensureError;

          const [refreshedProfile, refreshedMems] = await Promise.all([
            supabase
              .from('profiles')
              .select('*')
              .eq('id', currentUser.id)
              .maybeSingle(),
            supabase
              .from('company_members')
              .select('*, company:companies(*)')
              .eq('user_id', currentUser.id)
              .eq('is_active', true)
              .order('created_at', { ascending: true }),
          ]);
          if (refreshedProfile.error) throw refreshedProfile.error;
          if (refreshedMems.error) throw refreshedMems.error;
          prof = refreshedProfile.data;
          mems = refreshedMems.data ?? [];
        }

        const typedMems = mems as CompanyMember[];
        try {
          localStorage.setItem('buildtrack-offline-memberships', JSON.stringify(typedMems.map((membership) => ({
            user_id: currentUser.id,
            company_id: membership.company_id,
            company_name: membership.company?.name || membership.company_id,
            role: membership.role,
          } satisfies OfflineMembershipCache))));
        } catch (cacheError) {
          console.warn('Unable to cache workspace selection for offline entry:', cacheError);
        }
        if (typedMems.length === 0) {
          throw new Error('No active company membership was found for this account.');
        }
        setProfile((prof as Profile) || null);
        setMemberships(typedMems);

        const stored = localStorage.getItem('buildtrack-active-company');
        const validStored = typedMems.find((m) => m.company_id === stored);
        const validDefault = typedMems.find((m) => m.company_id === prof?.default_company_id);
        const chosen = validStored || validDefault || typedMems[0];

        if (chosen) {
          setActiveCompanyId(chosen.company_id);
          localStorage.setItem('buildtrack-active-company', chosen.company_id);
        }
      } catch (err) {
        const offlineMemberships = typeof navigator !== 'undefined' && !navigator.onLine
          ? getOfflineMemberships(currentUser.id)
          : [];
        if (offlineMemberships.length) {
          setProfile(null);
          setMemberships(offlineMemberships);
          const cachedCompanyId = localStorage.getItem('buildtrack-active-company');
          const chosen = offlineMemberships.find((membership) => membership.company_id === cachedCompanyId) || offlineMemberships[0];
          setActiveCompanyId(chosen.company_id);
          toast.info('Offline mode: using the locally cached workspace for field capture.');
        } else {
          setProfile(null);
          setMemberships([]);
          setActiveCompanyId(null);
        }
        console.error('Error loading user context:', err);
        if (!offlineMemberships.length) {
          toast.error('Unable to load your company workspace. Check your connection and try again.');
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      loadUserContext(data.session?.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        setLoading(true);
        loadUserContext(nextSession.user);
      } else {
        setProfile(null);
        setMemberships([]);
        setActiveCompanyId(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadUserContext]);

  const switchCompany = async (companyId: string) => {
    setActiveCompanyId(companyId);
    localStorage.setItem('buildtrack-active-company', companyId);
    if (user && isSupabaseConfigured) {
      await supabase.from('profiles').update({ default_company_id: companyId }).eq('id', user.id);
    }
  };

  const refreshAuthData = async () => {
    if (user) {
      await loadUserContext(user);
    }
  };

  const signOut = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    localStorage.removeItem('buildtrack-active-company');
    localStorage.removeItem('buildtrack-offline-memberships');
    setSession(null);
    setUser(null);
    setProfile(null);
    setMemberships([]);
    setActiveCompanyId(null);
  };

  const activeMembership = memberships.find((m) => m.company_id === activeCompanyId) || memberships[0] || null;

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        memberships,
        activeCompany: activeMembership?.company ?? null,
        activeRole: activeMembership?.role ?? null,
        loading,
        switchCompany,
        refreshAuthData,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
