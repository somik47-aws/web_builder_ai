export type UserPlan = 'free' | 'pro' | 'enterprise';

export interface UserProfile {
  userId: string;
  email: string;
  name: string;
  plan: UserPlan;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  idToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: string;
}

export interface AuthSession {
  user: UserProfile;
  tokens: AuthTokens;
  expiresAt: number;
}

export interface AuthResponse {
  user: UserProfile;
  tokens: AuthTokens;
}
