import { NextRequest, NextResponse } from 'next/server';
import type { AuthSession } from '@/types/auth';

const COOKIE_NAME = 'wb_session';
const MAX_AGE = 60 * 60 * 24 * 30;

export async function POST(request: NextRequest) {
  const session = (await request.json()) as AuthSession;
  const response = NextResponse.json({ ok: true });
  response.cookies.set(COOKIE_NAME, '1', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  });
  response.cookies.set('wb_has_refresh', session.tokens.refreshToken ? '1' : '0', {
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(COOKIE_NAME);
  response.cookies.delete('wb_has_refresh');
  return response;
}
