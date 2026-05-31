import {
  CognitoIdentityProviderClient,
  ConfirmForgotPasswordCommand,
  ConfirmSignUpCommand,
  ForgotPasswordCommand,
  GetUserCommand,
  GlobalSignOutCommand,
  InitiateAuthCommand,
  ResendConfirmationCodeCommand,
  SignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import type { AuthTokens } from './types';

const client = new CognitoIdentityProviderClient({});
const clientId = process.env.COGNITO_CLIENT_ID ?? '';

export function mapAuthResult(authResult: {
  AccessToken?: string;
  IdToken?: string;
  RefreshToken?: string;
  ExpiresIn?: number;
  TokenType?: string;
}): AuthTokens {
  if (!authResult.AccessToken || !authResult.IdToken || !authResult.RefreshToken) {
    throw new Error('Incomplete authentication result');
  }
  return {
    accessToken: authResult.AccessToken,
    idToken: authResult.IdToken,
    refreshToken: authResult.RefreshToken,
    expiresIn: authResult.ExpiresIn ?? 3600,
    tokenType: authResult.TokenType ?? 'Bearer',
  };
}

export async function cognitoSignUp(email: string, password: string, name: string) {
  return client.send(
    new SignUpCommand({
      ClientId: clientId,
      Username: email.toLowerCase(),
      Password: password,
      UserAttributes: [
        { Name: 'email', Value: email.toLowerCase() },
        { Name: 'given_name', Value: name },
      ],
    }),
  );
}

export async function cognitoConfirmSignUp(email: string, code: string) {
  return client.send(
    new ConfirmSignUpCommand({
      ClientId: clientId,
      Username: email.toLowerCase(),
      ConfirmationCode: code,
    }),
  );
}

export async function cognitoResendConfirmation(email: string) {
  return client.send(
    new ResendConfirmationCodeCommand({
      ClientId: clientId,
      Username: email.toLowerCase(),
    }),
  );
}

export async function cognitoLogin(email: string, password: string) {
  const result = await client.send(
    new InitiateAuthCommand({
      ClientId: clientId,
      AuthFlow: 'USER_PASSWORD_AUTH',
      AuthParameters: {
        USERNAME: email.toLowerCase(),
        PASSWORD: password,
      },
    }),
  );
  if (!result.AuthenticationResult) {
    throw new Error('Authentication failed');
  }
  return mapAuthResult(result.AuthenticationResult);
}

export async function cognitoRefresh(refreshToken: string) {
  const result = await client.send(
    new InitiateAuthCommand({
      ClientId: clientId,
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      AuthParameters: {
        REFRESH_TOKEN: refreshToken,
      },
    }),
  );
  if (!result.AuthenticationResult) {
    throw new Error('Token refresh failed');
  }
  return mapAuthResult({
    ...result.AuthenticationResult,
    RefreshToken: refreshToken,
  });
}

export async function cognitoForgotPassword(email: string) {
  return client.send(
    new ForgotPasswordCommand({
      ClientId: clientId,
      Username: email.toLowerCase(),
    }),
  );
}

export async function cognitoConfirmForgotPassword(
  email: string,
  code: string,
  newPassword: string,
) {
  return client.send(
    new ConfirmForgotPasswordCommand({
      ClientId: clientId,
      Username: email.toLowerCase(),
      ConfirmationCode: code,
      Password: newPassword,
    }),
  );
}

export async function cognitoLogout(accessToken: string) {
  return client.send(
    new GlobalSignOutCommand({
      AccessToken: accessToken,
    }),
  );
}

export async function cognitoGetUser(accessToken: string) {
  const result = await client.send(
    new GetUserCommand({
      AccessToken: accessToken,
    }),
  );
  const attrs = Object.fromEntries(
    (result.UserAttributes ?? []).map((a) => [a.Name, a.Value]),
  );
  return {
    username: result.Username ?? '',
    email: attrs.email ?? '',
    name: attrs.name ?? attrs.given_name ?? attrs.family_name ?? '',
    sub: attrs.sub ?? result.Username ?? '',
  };
}

export function cognitoErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'name' in err) {
    const name = (err as { name: string }).name;
    const message = 'message' in err ? String((err as { message: string }).message) : name;
    switch (name) {
      case 'UsernameExistsException':
        return 'An account with this email already exists';
      case 'NotAuthorizedException':
        return 'Incorrect email or password';
      case 'UserNotConfirmedException':
        return 'Please verify your email before signing in';
      case 'CodeMismatchException':
        return 'Invalid verification code';
      case 'ExpiredCodeException':
        return 'Verification code has expired';
      case 'InvalidPasswordException':
        return 'Password does not meet requirements';
      case 'LimitExceededException':
        return 'Too many attempts. Please try again later';
      default:
        return message;
    }
  }
  return err instanceof Error ? err.message : 'An unexpected error occurred';
}
