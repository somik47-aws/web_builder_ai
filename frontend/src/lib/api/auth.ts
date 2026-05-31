import type { AuthResponse, UserProfile } from '@/types/auth';
import { apiRequest } from './client';

export async function signup(params: {
  email: string;
  password: string;
  name: string;
}): Promise<{ message: string; user: UserProfile; userConfirmed: boolean }> {
  return apiRequest('/auth/signup', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function login(params: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function verifyEmail(params: {
  email: string;
  code?: string;
  action?: 'confirm' | 'resend';
}): Promise<{ message: string }> {
  return apiRequest('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function forgotPassword(email: string): Promise<{ message: string }> {
  return apiRequest('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function confirmForgotPassword(params: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<{ message: string }> {
  return apiRequest('/auth/forgot-password/confirm', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function refreshToken(refreshToken: string): Promise<AuthResponse> {
  return apiRequest('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken }),
  });
}

export async function logout(accessToken: string): Promise<{ message: string }> {
  return apiRequest('/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ accessToken }),
  });
}

export async function syncProfile(accessToken: string): Promise<{ user: UserProfile }> {
  return apiRequest('/auth/sync', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

export async function getProfile(accessToken: string): Promise<{ user: UserProfile }> {
  return apiRequest('/auth/profile', {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}
