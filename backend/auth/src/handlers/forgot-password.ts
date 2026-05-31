import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { cognitoForgotPassword, cognitoConfirmForgotPassword, cognitoErrorMessage } from '../lib/cognito';
import { errorResponse, jsonResponse, parseBody } from '../lib/response';

interface ForgotPasswordBody {
  email: string;
}

interface ConfirmForgotPasswordBody {
  email: string;
  code: string;
  newPassword: string;
}

export async function handleForgotPassword(
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> {
  try {
    const body = parseBody<ForgotPasswordBody>(event.body);
    if (!body.email) {
      return errorResponse(400, 'email is required');
    }

    await cognitoForgotPassword(body.email);
    return jsonResponse(200, { message: 'Password reset code sent to your email' });
  } catch (err) {
    return errorResponse(400, cognitoErrorMessage(err), 'FORGOT_PASSWORD_FAILED');
  }
}

export async function handleConfirmForgotPassword(
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> {
  try {
    const body = parseBody<ConfirmForgotPasswordBody>(event.body);
    if (!body.email || !body.code || !body.newPassword) {
      return errorResponse(400, 'email, code, and newPassword are required');
    }

    await cognitoConfirmForgotPassword(body.email, body.code, body.newPassword);
    return jsonResponse(200, { message: 'Password reset successfully' });
  } catch (err) {
    return errorResponse(400, cognitoErrorMessage(err), 'RESET_PASSWORD_FAILED');
  }
}
