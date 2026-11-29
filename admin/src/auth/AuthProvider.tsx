import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, getToken, onUnauthorized, setToken } from '../lib/api';
import { errorMessage } from '../lib/errors';

type AuthStatus = 'loading' | 'signed_out' | 'admin' | 'error';

interface AuthState {
  status: AuthStatus;
  email: string | null;
  error: string | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  recheck: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(() => (getToken() ? 'loading' : 'signed_out'));
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkNonce, setCheckNonce] = useState(0);

  // Any 401 from the API (expired / invalid token) logs the user out.
  useEffect(() => {
    onUnauthorized(() => {
      setEmail(null);
      setStatus('signed_out');
    });
    return () => onUnauthorized(null);
  }, []);

  // Validate a stored token on startup.
  useEffect(() => {
    if (!getToken()) {
      setStatus('signed_out');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    setError(null);
    api
      .get<{ email: string }>('/api/admin/me')
      .then((me) => {
        if (cancelled) return;
        setEmail(me.email);
        setStatus('admin');
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (!getToken()) return; // 401 handler already signed us out
        setError(errorMessage(e));
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [checkNonce]);

  const signIn = useCallback(async (em: string, password: string) => {
    try {
      const res = await api.post<{ token: string; email: string }>('/api/admin/login', { email: em.trim(), password });
      setToken(res.token);
      setEmail(res.email);
      setError(null);
      setStatus('admin');
      return null;
    } catch (e) {
      return errorMessage(e);
    }
  }, []);

  const signOut = useCallback(async () => {
    setToken(null);
    setEmail(null);
    setStatus('signed_out');
  }, []);

  const recheck = useCallback(() => setCheckNonce((n) => n + 1), []);

  return <AuthContext.Provider value={{ status, email, error, signIn, signOut, recheck }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
