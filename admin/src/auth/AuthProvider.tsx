import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/errors';

type AuthStatus = 'loading' | 'signed_out' | 'checking' | 'not_admin' | 'admin' | 'error';

interface AuthState {
  status: AuthStatus;
  session: Session | null;
  error: string | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  recheck: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [checkNonce, setCheckNonce] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (!data.session) setStatus('signed_out');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) setStatus('signed_out');
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setStatus('checking');
    setError(null);
    supabase.rpc('is_admin').then(({ data, error: err }) => {
      if (cancelled) return;
      if (err) {
        setError(errorMessage(err));
        setStatus('error');
      } else {
        setStatus(data === true ? 'admin' : 'not_admin');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId, checkNonce]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return err ? errorMessage(err) : null;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setStatus('signed_out');
  }, []);

  const recheck = useCallback(() => setCheckNonce((n) => n + 1), []);

  return (
    <AuthContext.Provider value={{ status, session, error, signIn, signOut, recheck }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
