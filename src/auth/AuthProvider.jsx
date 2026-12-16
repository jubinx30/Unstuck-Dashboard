import { useCallback, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { AuthContext, useAuth } from './useAuth';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  const verifyAdmin = useCallback(async (nextSession) => {
    if (!nextSession) {
      setSession(null);
      setIsAdmin(false);
      setLoading(false);
      return false;
    }

    try {
      const { data, error } = await supabase.rpc('is_admin');
      if (error || data !== true) {
        await supabase.auth.signOut();
        setSession(null);
        setIsAdmin(false);
        setLoading(false);
        return false;
      }
      setSession(nextSession);
      setIsAdmin(true);
      setLoading(false);
      return true;
    } catch {
      await supabase.auth.signOut();
      setSession(null);
      setIsAdmin(false);
      setLoading(false);
      return false;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (!mounted) return;
      verifyAdmin(initialSession);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      if (!nextSession) {
        setSession(null);
        setIsAdmin(false);
        setLoading(false);
      } else {
        verifyAdmin(nextSession);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [verifyAdmin]);

function isNetworkError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!err) return false;
  if (err.name === 'AuthRetryableFetchError' || err.status === 0) return true;
  const msg = String(err.message || err);
  return /failed to fetch|network|timeout|timed out|offline|load failed/i.test(msg);
}

  const signIn = useCallback(async (email, password) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        return {
          ok: false,
          error: isNetworkError(error)
            ? 'Check your network connection and try again.'
            : 'Invalid email or password.',
        };
      }
      const { data: adminFlag, error: rpcError } = await supabase.rpc('is_admin');
      if (rpcError || adminFlag !== true) {
        await supabase.auth.signOut().catch(() => {});
        setSession(null);
        setIsAdmin(false);
        return {
          ok: false,
          error:
            rpcError && isNetworkError(rpcError)
              ? 'Check your network connection and try again.'
              : 'This account does not have admin access.',
        };
      }
      setSession(data.session);
      setIsAdmin(true);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: isNetworkError(err)
          ? 'Check your network connection and try again.'
          : 'Unable to sign in right now. Please try again.',
      };
    }
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setIsAdmin(false);
  }, []);

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, isAdmin, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function RequireAdmin({ children }) {
  const { session, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center animate-pulse">
            <span className="material-symbols-outlined text-[22px]">spa</span>
          </div>
          <p className="font-body text-[14px] text-light-on-surface-variant">Verifying admin session…</p>
        </div>
      </div>
    );
  }

  if (!session || !isAdmin) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
