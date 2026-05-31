import type { APIGatewayProxyResult } from 'aws-lambda';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

export function jsonResponse(
  statusCode: number,
  body: unknown,
): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      ...CORS_HEADERS,
    },
    body: JSON.stringify(body),
  };
}

export function errorResponse(statusCode: number, message: string, code?: string): APIGatewayProxyResult {
  return jsonResponse(statusCode, { error: message, code: code ?? 'ERROR' });
}

export function parseBody<T>(body: string | null): T {
  if (!body) {
    throw new Error('Request body is required');
  }
  return JSON.parse(body) as T;
}
