import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getUserById } from '../lib/dynamodb';
import { errorResponse, jsonResponse } from '../lib/response';

export async function handleProfile(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const claims = event.requestContext.authorizer?.claims as Record<string, string> | undefined;
  const userId = claims?.sub;

  if (!userId) {
    return errorResponse(401, 'Unauthorized');
  }

  const user = await getUserById(userId);
  if (!user) {
    return errorResponse(404, 'User profile not found');
  }

  return jsonResponse(200, { user });
}
