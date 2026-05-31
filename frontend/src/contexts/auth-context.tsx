'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import * as authApi from '@/lib/api/auth';
import { getGoogleLoginUrl } from '@/lib/cognito-oauth';
import {
  buildSession,
  clearSession,
  getSession,
  isSessionValid,
  saveSession,
  shouldRefresh,
} from '@/lib/session';
import type { AuthSession, AuthTokens, UserProfile } from '@/types/auth';

interface AuthContextValue {
  user: UserProfile | null;
  session: AuthSession | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  setSessionFromTokens: (user: UserProfile, tokens: AuthTokens) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function persistServerSession(session: AuthSession): Promise<void> {
  await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(session),
  });
}

async function clearServerSession(): Promise<void> {
  await fetch('/api/auth/session', { method: 'DELETE' });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const applySession = useCallback(async (next: AuthSession | null) => {
    if (next) {
      saveSession(next);
      await persistServerSession(next);
      setSession(next);
    } else {
      clearSession();
      await clearServerSession();
      setSession(null);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const current = getSession();
    if (!current?.tokens.refreshToken) return;

    try {
      const result = await authApi.refreshToken(current.tokens.refreshToken);
      const next = buildSession(result.user, result.tokens);
      await applySession(next);
    } catch {
      await applySession(null);
    }
  }, [applySession]);

  useEffect(() => {
    const init = async () => {
      const stored = getSession();
      if (stored && shouldRefresh(stored)) {
        await refreshSession();
      } else if (stored && isSessionValid(stored)) {
        setSession(stored);
        await persistServerSession(stored);
      }
      setIsLoading(false);
    };
    void init();
  }, [refreshSession]);

  useEffect(() => {
    if (!session || !shouldRefresh(session)) return;
    const interval = setInterval(() => {
      void refreshSession();
    }, 60_000);
    return () => clearInterval(interval);
  }, [session, refreshSession]);

  const setSessionFromTokens = useCallback(
    async (user: UserProfile, tokens: AuthTokens) => {
      const next = buildSession(user, tokens);
      await applySession(next);
    },
    [applySession],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await authApi.login({ email, password });
      await setSessionFromTokens(result.user, result.tokens);
      router.push('/dashboard');
    },
    [router, setSessionFromTokens],
  );

  const signup = useCallback(
    async (email: string, password: string, name: string) => {
      await authApi.signup({ email, password, name });
      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
    },
    [router],
  );

  const logout = useCallback(async () => {
    const current = getSession();
    if (current?.tokens.accessToken) {
      try {
        await authApi.logout(current.tokens.accessToken);
      } catch {
        /* ignore – clear local session anyway */
      }
    }
    await applySession(null);
    router.push('/login');
  }, [applySession, router]);

  const loginWithGoogle = useCallback(async () => {
    const url = await getGoogleLoginUrl();
    window.location.href = url;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      isLoading,
      isAuthenticated: !!session && isSessionValid(session),
      login,
      signup,
      logout,
      refreshSession,
      setSessionFromTokens,
      loginWithGoogle,
    }),
    [
      session,
      isLoading,
      login,
      signup,
      logout,
      refreshSession,
      setSessionFromTokens,
      loginWithGoogle,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
