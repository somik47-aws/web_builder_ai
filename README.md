# AI Website Builder SaaS

Monorepo for an AI-powered website builder platform.

## Repository layout

```
web_builder_ai/
├── infrastructure/     # AWS CDK v2 (TypeScript)
├── frontend/           # Next.js 15 + Tailwind + shadcn (auth UI)
├── backend/auth/       # Auth Lambda handler (Cognito + DynamoDB)
└── docs/               # Architecture & auth guides
```

## Current status

- **Infrastructure** – CDK stacks (Cognito, DynamoDB, API Gateway, Lambda, etc.)
- **Authentication** – Full signup/login/OAuth module (see [docs/AUTH.md](./docs/AUTH.md))

## Getting started

1. Read [infrastructure/README.md](./infrastructure/README.md)
2. Review [infrastructure/docs/ARCHITECTURE.md](./infrastructure/docs/ARCHITECTURE.md)
3. Bootstrap and deploy:

```bash
cd infrastructure
npm install
npm run build
cdk bootstrap
npm run deploy:dev
```

## Tech stack (target)

| Layer | Technologies |
|-------|----------------|
| Frontend | Next.js 15, TypeScript, Tailwind, shadcn |
| Backend | Lambda, API Gateway, DynamoDB, Cognito, S3, Step Functions, EventBridge |
| DNS | Route 53, ACM |
| Hosting | Amplify |
| IaC | AWS CDK v2 TypeScript |
