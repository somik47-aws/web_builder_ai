import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { cognitoRefresh, cognitoErrorMessage } from '../lib/cognito';
import { getUserById } from '../lib/dynamodb';
import { errorResponse, jsonResponse, parseBody } from '../lib/response';
import type { AuthResponse } from '../lib/types';

interface RefreshBody {
  refreshToken: string;
}

export async function handleRefresh(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    const body = parseBody<RefreshBody>(event.body);
    if (!body.refreshToken) {
      return errorResponse(400, 'refreshToken is required');
    }

    const tokens = await cognitoRefresh(body.refreshToken);

    // Decode sub from id token payload (base64) for user lookup
    const payload = JSON.parse(
      Buffer.from(tokens.idToken.split('.')[1], 'base64url').toString('utf8'),
    ) as { sub: string };
    const user = await getUserById(payload.sub);
    if (!user) {
      return errorResponse(404, 'User profile not found');
    }

    const response: AuthResponse = { user, tokens };
    return jsonResponse(200, response);
  } catch (err) {
    return errorResponse(401, cognitoErrorMessage(err), 'REFRESH_FAILED');
  }
}
