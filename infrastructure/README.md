# AI Website Builder – AWS Infrastructure

AWS CDK v2 (TypeScript) infrastructure for the AI Website Builder SaaS platform. This package defines **infrastructure only**—no application runtime code.

## Architecture overview

| Layer | AWS services |
|-------|----------------|
| Frontend | Amplify Hosting (Next.js 15 WEB_COMPUTE) |
| API | API Gateway REST + Cognito authorizer |
| Compute | Lambda (placeholder handlers) |
| Orchestration | Step Functions, EventBridge custom bus |
| Data | DynamoDB (9 tables), S3 (4 buckets) |
| Auth | Cognito User Pool + app client |
| DNS/TLS | Route 53, ACM (when domain configured) |

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for the full solution design.

## Folder structure

```
infrastructure/
├── bin/
│   └── app.ts                 # CDK app entry – wires all stacks
├── config/
│   └── *.env.example          # Environment variable templates
├── docs/
│   └── ARCHITECTURE.md        # Solution architecture
├── lib/
│   ├── config/
│   │   ├── constants.ts       # Naming, table names, Lambda IDs
│   │   └── environments.ts    # dev / staging / prod config
│   ├── constructs/
│   │   ├── dynamodb-table.ts  # Reusable table construct
│   │   └── ssm-export.ts      # SSM cross-stack exports
│   ├── iam/
│   │   ├── policies.ts        # Composable IAM policy statements
│   │   └── roles.ts           # Lambda execution roles
│   ├── stacks/
│   │   ├── cognito-stack.ts
│   │   ├── dynamodb-stack.ts
│   │   ├── s3-stack.ts
│   │   ├── lambda-stack.ts
│   │   ├── api-gateway-stack.ts
│   │   ├── route53-stack.ts
│   │   └── amplify-stack.ts
│   └── types/
│       └── stack-props.ts
├── cdk.json
├── package.json
└── tsconfig.json
```

## Stacks

| Stack | ID pattern | Purpose |
|-------|------------|---------|
| DynamoDB | `web-builder-{env}-dynamodb` | 9 application tables + GSIs |
| Cognito | `web-builder-{env}-cognito` | User pool, OAuth client, hosted UI domain |
| S3 | `web-builder-{env}-s3` | Assets, generated sites, deployments, audit logs |
| Lambda | `web-builder-{env}-lambda` | Placeholder functions, EventBridge, Step Functions |
| API Gateway | `web-builder-{env}-api` | REST API, Cognito authorizer, CORS |
| Route 53 | `web-builder-{env}-route53` | Custom API domain (optional) |
| Amplify | `web-builder-{env}-amplify` | Next.js frontend hosting |

**Deploy order** (handled via `addDependency` in `bin/app.ts`):

```
DynamoDB, Cognito, S3  →  Lambda  →  API Gateway  →  Route 53
                                              ↘  Amplify
```

## DynamoDB tables

| Table | Partition key | Sort key | GSIs |
|-------|---------------|----------|------|
| Users | userId | – | EmailIndex |
| Projects | projectId | – | UserIdIndex |
| Conversations | conversationId | – | ProjectIdIndex |
| Domains | domainId | – | ProjectIdIndex, DomainNameIndex |
| Deployments | deploymentId | – | ProjectIdIndex |
| GeneratedSites | siteId | – | ProjectIdIndex |
| Subscriptions | subscriptionId | – | UserIdIndex, StripeCustomerIdIndex |
| Templates | templateId | – | CategoryIndex |
| AuditLogs | logId | timestamp | UserIdIndex, ResourceIndex |

Streams: `Users`, `Projects`, `AuditLogs` (for async processing / compliance).

## Prerequisites

- Node.js 20+
- AWS CLI installed and configured (`aws configure`)
- AWS CDK CLI (`npm install -g aws-cdk` or use `npx cdk`)
- **Account & region** exported (required for deploy):

```bash
export CDK_DEFAULT_ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export CDK_DEFAULT_REGION=us-east-1
# Or: npm run cdk:env   # prints export lines to paste
```

- Bootstrapped account/region: `cdk bootstrap aws://$CDK_DEFAULT_ACCOUNT/$CDK_DEFAULT_REGION`

If you see *"Unable to resolve AWS account to use"*, credentials are missing or `CDK_DEFAULT_ACCOUNT` is not set.

## Quick start

```bash
cd infrastructure
npm install
npm run build
npm run synth -- -c env=dev
```

Deploy all stacks to **dev**:

```bash
npm run deploy:dev
```

Deploy **staging** or **prod**:

```bash
npm run deploy:staging
npm run deploy:prod
```

## Environment configuration

Pass the target environment with CDK context:

```bash
cdk deploy --all -c env=dev      # default
cdk deploy --all -c env=staging
cdk deploy --all -c env=prod
```

| Variable | Description |
|----------|-------------|
| `CDK_DEFAULT_ACCOUNT` | AWS account ID |
| `CDK_DEFAULT_REGION` | AWS region (default `us-east-1`) |
| `WB_DOMAIN_NAME` | Root domain for Route 53 / Amplify custom domains |
| `WB_HOSTED_ZONE_ID` | Existing hosted zone ID (optional; creates zone if omitted) |
| `WB_AMPLIFY_USE_GITHUB` | Set `true` to wire GitHub at deploy time |
| `WB_GITHUB_OWNER` / `WB_GITHUB_REPO` | GitHub coordinates when using Amplify Git provider |
| `WB_GITHUB_TOKEN_SECRET_NAME` | Secrets Manager secret with `{ "token": "..." }` |

See [config/dev.env.example](./config/dev.env.example).

### Environment differences

| Setting | dev | staging | prod |
|---------|-----|---------|------|
| Removal policy | Destroy | Retain | Retain |
| PITR | Off | On | On |
| Deletion protection | Off | Off | On |
| MFA | Optional | Optional | Required |
| Lambda memory | 256 MB | 512 MB | 1024 MB |

## IAM & security

- **Lambda roles**: least-privilege per function via `lib/iam/policies.ts`
- **S3**: block public access, enforce SSL, deny insecure transport
- **DynamoDB**: AWS-managed encryption, PITR in non-dev
- **API Gateway**: Cognito JWT authorizer on protected routes
- **Cognito**: strong password policy, optional/required MFA by environment
- **SSM**: stack outputs exported under `/web-builder/{env}/…`

## Cross-stack discovery

Parameters are written to SSM Parameter Store, e.g.:

- `/web-builder/dev/api/url`
- `/web-builder/dev/cognito/userPoolId`
- `/web-builder/dev/dynamodb/Projects/arn`

Application Lambdas (when added) can read these at deploy time via environment variables or runtime SSM lookups.

## Lambda placeholders

Eight placeholder functions return HTTP 501 until application code is deployed:

- `api-handler`, `auth-handler`, `project-handler`, `conversation-handler`
- `deployment-handler`, `domain-handler`, `site-generator`, `webhook-handler`

Replace inline code with `lambda.Code.fromAsset('path/to/bundle')` when the backend is implemented.

## Amplify

By default, the Amplify app is created **without** a Git repository. Connect your Next.js repo in the AWS Amplify console after deploy, or set `WB_AMPLIFY_USE_GITHUB=true` and provide a Secrets Manager GitHub token.

## Useful commands

| Command | Description |
|---------|-------------|
| `npm run build` | Compile TypeScript |
| `npm run synth` | Synthesize CloudFormation |
| `npm run diff` | Diff against deployed stacks |
| `npm run deploy` | Deploy all stacks (uses default context) |
| `npm run destroy` | Tear down all stacks |

## Next steps (application phase)

1. Add `frontend/` (Next.js 15 + Tailwind + shadcn) and connect to Amplify
2. Replace Lambda placeholders with real handlers
3. Wire AI generation into Step Functions (`site-generation-workflow`)
4. Enable WAF on API Gateway for staging/prod
5. Add CI/CD pipeline (CodePipeline or GitHub Actions) for CDK and app
