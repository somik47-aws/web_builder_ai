import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { cognitoSignUp, cognitoErrorMessage } from '../lib/cognito';
import { createUserProfile } from '../lib/dynamodb';
import { errorResponse, jsonResponse, parseBody } from '../lib/response';

interface SignupBody {
  email: string;
  password: string;
  name: string;
}

export async function handleSignup(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    const body = parseBody<SignupBody>(event.body);
    if (!body.email || !body.password || !body.name) {
      return errorResponse(400, 'email, password, and name are required');
    }

    const result = await cognitoSignUp(body.email, body.password, body.name);
    const userId = result.UserSub;
    if (!userId) {
      return errorResponse(500, 'Failed to create user');
    }

    const user = await createUserProfile({
      userId,
      email: body.email,
      name: body.name,
    });

    return jsonResponse(201, {
      message: 'Account created. Please verify your email.',
      user,
      userConfirmed: result.UserConfirmed ?? false,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'ConditionalCheckFailedException') {
      return errorResponse(409, 'User profile already exists');
    }
    return errorResponse(400, cognitoErrorMessage(err), 'SIGNUP_FAILED');
  }
}
