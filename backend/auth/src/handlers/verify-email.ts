import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import {
  cognitoConfirmSignUp,
  cognitoResendConfirmation,
  cognitoErrorMessage,
} from '../lib/cognito';
import { errorResponse, jsonResponse, parseBody } from '../lib/response';

interface VerifyEmailBody {
  email: string;
  code?: string;
  action?: 'confirm' | 'resend';
}

export async function handleVerifyEmail(
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> {
  try {
    const body = parseBody<VerifyEmailBody>(event.body);
    if (!body.email) {
      return errorResponse(400, 'email is required');
    }

    const action = body.action ?? (body.code ? 'confirm' : 'resend');

    if (action === 'resend') {
      await cognitoResendConfirmation(body.email);
      return jsonResponse(200, { message: 'Verification code sent' });
    }

    if (!body.code) {
      return errorResponse(400, 'code is required for confirmation');
    }

    await cognitoConfirmSignUp(body.email, body.code);
    return jsonResponse(200, { message: 'Email verified successfully' });
  } catch (err) {
    return errorResponse(400, cognitoErrorMessage(err), 'VERIFY_FAILED');
  }
}
