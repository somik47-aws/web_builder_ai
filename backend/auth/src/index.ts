import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { handleSignup } from './handlers/signup';
import { handleLogin } from './handlers/login';
import { handleVerifyEmail } from './handlers/verify-email';
import { handleForgotPassword, handleConfirmForgotPassword } from './handlers/forgot-password';
import { handleRefresh } from './handlers/refresh';
import { handleLogout } from './handlers/logout';
import { handleSync } from './handlers/sync';
import { handleProfile } from './handlers/profile';
import { errorResponse, jsonResponse } from './lib/response';

function resolveRoute(event: APIGatewayProxyEvent): string {
  const resource = event.resource ?? '';
  if (resource.startsWith('/auth')) {
    return resource.replace(/^\//, '');
  }

  const parts = (event.path ?? '').split('/').filter(Boolean);
  const authIdx = parts.indexOf('auth');
  if (authIdx >= 0) {
    return parts.slice(authIdx).join('/');
  }

  return '';
}

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(200, {});
  }

  const route = resolveRoute(event);
  const method = event.httpMethod;

  try {
    if (method === 'POST' && route === 'auth/signup') return handleSignup(event);
    if (method === 'POST' && route === 'auth/login') return handleLogin(event);
    if (method === 'POST' && route === 'auth/verify-email') return handleVerifyEmail(event);
    if (method === 'POST' && route === 'auth/forgot-password') return handleForgotPassword(event);
    if (method === 'POST' && route === 'auth/forgot-password/confirm') {
      return handleConfirmForgotPassword(event);
    }
    if (method === 'POST' && route === 'auth/refresh') return handleRefresh(event);
    if (method === 'POST' && route === 'auth/logout') return handleLogout(event);
    if (method === 'POST' && route === 'auth/sync') return handleSync(event);
    if (method === 'GET' && route === 'auth/profile') return handleProfile(event);

    return errorResponse(404, `Route not found: ${method} ${route}`);
  } catch (err) {
    console.error('Unhandled error', err);
    return errorResponse(500, 'Internal server error');
  }
}
