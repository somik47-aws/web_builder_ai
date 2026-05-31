import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { cognitoLogin, cognitoGetUser, cognitoErrorMessage } from '../lib/cognito';
import { getUserById, upsertUserProfile } from '../lib/dynamodb';
import { errorResponse, jsonResponse, parseBody } from '../lib/response';
import type { AuthResponse } from '../lib/types';

interface LoginBody {
  email: string;
  password: string;
}

export async function handleLogin(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    const body = parseBody<LoginBody>(event.body);
    if (!body.email || !body.password) {
      return errorResponse(400, 'email and password are required');
    }

    const tokens = await cognitoLogin(body.email, body.password);
    const cognitoUser = await cognitoGetUser(tokens.accessToken);

    let user = await getUserById(cognitoUser.sub);
    if (!user) {
      user = await upsertUserProfile({
        userId: cognitoUser.sub,
        email: cognitoUser.email || body.email,
        name: cognitoUser.name || body.email.split('@')[0],
      });
    }

    const response: AuthResponse = { user, tokens };
    return jsonResponse(200, response);
  } catch (err) {
    return errorResponse(401, cognitoErrorMessage(err), 'LOGIN_FAILED');
  }
}
