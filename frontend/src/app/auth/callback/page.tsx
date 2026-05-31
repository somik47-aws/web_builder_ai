'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';
import { exchangeCodeForTokens } from '@/lib/cognito-oauth';
import { syncProfile } from '@/lib/api/auth';
import type { AuthTokens } from '@/types/auth';

function OAuthCallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSessionFromTokens } = useAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get('code');
    const oauthError = searchParams.get('error');

    if (oauthError) {
      setError(oauthError);
      return;
    }

    if (!code) {
      setError('Missing authorization code');
      return;
    }

    const run = async () => {
      try {
        const tokenResponse = await exchangeCodeForTokens(code);
        const tokens: AuthTokens = {
          accessToken: tokenResponse.access_token,
          idToken: tokenResponse.id_token,
          refreshToken: tokenResponse.refresh_token,
          expiresIn: tokenResponse.expires_in,
          tokenType: tokenResponse.token_type,
        };

        const { user } = await syncProfile(tokens.accessToken);
        await setSessionFromTokens(user, tokens);
        router.replace('/dashboard');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'OAuth sign-in failed');
      }
    };

    void run();
  }, [searchParams, router, setSessionFromTokens]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="text-destructive">{error}</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center">
      <p className="text-muted-foreground">Completing sign-in…</p>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense>
      <OAuthCallbackHandler />
    </Suspense>
  );
}
