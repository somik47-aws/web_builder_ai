import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { cognitoLogout, cognitoErrorMessage } from '../lib/cognito';
import { errorResponse, jsonResponse, parseBody } from '../lib/response';

interface LogoutBody {
  accessToken: string;
}

export async function handleLogout(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    const authHeader = event.headers.Authorization ?? event.headers.authorization;
    const body = event.body ? parseBody<LogoutBody>(event.body) : null;
    const accessToken =
      body?.accessToken ??
      (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined);

    if (!accessToken) {
      return errorResponse(400, 'accessToken is required');
    }

    await cognitoLogout(accessToken);
    return jsonResponse(200, { message: 'Logged out successfully' });
  } catch (err) {
    return errorResponse(400, cognitoErrorMessage(err), 'LOGOUT_FAILED');
  }
}
