import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { cognitoGetUser, cognitoErrorMessage } from '../lib/cognito';
import { upsertUserProfile } from '../lib/dynamodb';
import { errorResponse, jsonResponse } from '../lib/response';

/** Sync Cognito user (e.g. after Google OAuth) to DynamoDB profile */
export async function handleSync(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    const authHeader = event.headers.Authorization ?? event.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return errorResponse(401, 'Authorization header required');
    }

    const accessToken = authHeader.slice(7);
    const cognitoUser = await cognitoGetUser(accessToken);

    const user = await upsertUserProfile({
      userId: cognitoUser.sub,
      email: cognitoUser.email,
      name: cognitoUser.name || cognitoUser.email.split('@')[0],
    });

    return jsonResponse(200, { user });
  } catch (err) {
    return errorResponse(401, cognitoErrorMessage(err), 'SYNC_FAILED');
  }
}
