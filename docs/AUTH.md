# Authentication Module

## Overview

End-to-end authentication for AI Website Builder using **Cognito**, **JWT access/id tokens**, **refresh tokens**, **Google OAuth**, and **DynamoDB** user profiles.

## Architecture

```
Browser (Next.js)
  ├─ Email/password → API Gateway → auth-handler → Cognito InitiateAuth
  ├─ Google OAuth   → Cognito Hosted UI → /auth/callback → token exchange → /auth/sync
  └─ Session        → localStorage + httpOnly cookie (middleware)

auth-handler
  ├─ Cognito Identity Provider API
  └─ DynamoDB Users table
```

## Setup

### 1. Deploy infrastructure

```bash
cd infrastructure
npm install && npm run build
cdk deploy web-builder-dev-cognito web-builder-dev-lambda web-builder-dev-api -c env=dev
```

Note stack outputs: `UserPoolClientId`, `ApiUrl`, `CognitoDomain`.

### 2. Google OAuth (optional)

1. Create OAuth credentials in [Google Cloud Console](https://console.cloud.google.com/).
2. Authorized redirect URI: `https://{cognito-domain}/oauth2/idpresponse`
3. Deploy Cognito with:

```bash
export WB_GOOGLE_CLIENT_ID=...
export WB_GOOGLE_CLIENT_SECRET=...
cdk deploy web-builder-dev-cognito -c env=dev
```

### 3. Frontend

```bash
cd frontend
cp .env.local.example .env.local
# Fill NEXT_PUBLIC_* values from CDK outputs
npm install
npm run dev
```

## Protected routes

Next.js `middleware.ts` checks the `wb_session` cookie set after login. Unauthenticated users are redirected to `/login`.

## Token refresh

`AuthProvider` refreshes tokens automatically when expiry is within 5 minutes via `POST /auth/refresh`.
