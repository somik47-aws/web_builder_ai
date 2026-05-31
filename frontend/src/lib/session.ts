import type { AuthSession, AuthTokens, UserProfile } from '@/types/auth';

const SESSION_KEY = 'wb_auth_session';

export function buildSession(user: UserProfile, tokens: AuthTokens): AuthSession {
  return {
    user,
    tokens,
    expiresAt: Date.now() + tokens.expiresIn * 1000,
  };
}

export function getSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as AuthSession;
    if (session.expiresAt < Date.now()) {
      return session.tokens.refreshToken ? session : null;
    }
    return session;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

export function isSessionValid(session: AuthSession | null): boolean {
  if (!session) return false;
  return session.expiresAt > Date.now() - 60_000;
}

export function shouldRefresh(session: AuthSession): boolean {
  return session.expiresAt - Date.now() < 5 * 60_000;
}
