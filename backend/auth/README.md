# Auth Lambda Handler

Authentication API backed by **Amazon Cognito** and **DynamoDB** user profiles.

## Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/signup` | Public | Register user (Cognito + DynamoDB) |
| POST | `/auth/login` | Public | Email/password login, returns JWT tokens |
| POST | `/auth/verify-email` | Public | Confirm code or resend verification |
| POST | `/auth/forgot-password` | Public | Request password reset code |
| POST | `/auth/forgot-password/confirm` | Public | Confirm reset with code + new password |
| POST | `/auth/refresh` | Public | Exchange refresh token for new tokens |
| POST | `/auth/logout` | Bearer | Global sign-out |
| POST | `/auth/sync` | Bearer | Upsert profile after OAuth |
| GET | `/auth/profile` | Cognito JWT | Get DynamoDB profile |

## User schema (DynamoDB)

```json
{
  "userId": "cognito-sub",
  "email": "user@example.com",
  "name": "Jane Doe",
  "plan": "free",
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

## Environment variables

| Variable | Description |
|----------|-------------|
| `COGNITO_CLIENT_ID` | App client ID |
| `COGNITO_USER_POOL_ID` | User pool ID |
| `USERS_TABLE` | DynamoDB Users table name |

## Local typecheck

```bash
npm install
npm run typecheck
```
