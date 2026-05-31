# AI Website Builder SaaS – AWS Solution Architecture

## 1. Executive summary

This document describes the AWS architecture for an AI-powered website builder delivered as a multi-tenant SaaS product. The platform lets authenticated users create projects, converse with AI to generate sites, manage custom domains, deploy static assets, and manage subscriptions.

**Scope of this repository phase:** infrastructure only (CDK). Application layers (Next.js UI, Lambda business logic) are defined in a subsequent phase.

## 2. Goals & constraints

| Goal | Approach |
|------|----------|
| Serverless scale | Lambda, API Gateway, DynamoDB on-demand |
| Secure multi-tenancy | Cognito JWT + partition keys / GSIs per tenant |
| Fast iteration | CDK, env-specific config, placeholder Lambdas |
| Audit & compliance | AuditLogs table, S3 audit bucket, API access logs |
| Async site generation | EventBridge + Step Functions workflow |
| Global-ready DNS | Route 53 + ACM custom domains |

## 3. High-level architecture

```mermaid
flowchart TB
  subgraph Users
    Browser[Browser / Next.js 15]
  end

  subgraph Frontend
    Amplify[AWS Amplify Hosting]
  end

  subgraph Edge
    R53[Route 53]
    ACM[ACM TLS]
    APIGW[API Gateway REST]
  end

  subgraph Auth
    Cognito[Cognito User Pool]
  end

  subgraph Compute
    Lambda[Lambda Functions]
    SFN[Step Functions]
    EB[EventBridge Bus]
  end

  subgraph Data
    DDB[(DynamoDB)]
    S3[(S3 Buckets)]
  end

  Browser --> Amplify
  Browser --> Cognito
  Browser --> APIGW
  Amplify --> APIGW
  R53 --> APIGW
  ACM --> APIGW
  APIGW --> Cognito
  APIGW --> Lambda
  Lambda --> DDB
  Lambda --> S3
  Lambda --> EB
  EB --> SFN
  EB --> Lambda
  SFN --> Lambda
  DDB -->|Streams| Lambda
```

## 4. Component reference

### 4.1 Frontend – AWS Amplify

- **Platform:** `WEB_COMPUTE` for Next.js 15 SSR/ISR
- **Auth config:** environment variables for Cognito pool ID, client ID, issuer, API URL
- **Custom domain:** optional `app.{domain}` via Amplify domain association
- **Build:** default buildSpec for `npm ci` / `npm run build` (adjust when monorepo is added)

### 4.2 API – Amazon API Gateway

- Regional REST API with stage per environment (`dev`, `staging`, `prod`)
- **Cognito user pool authorizer** on `/v1/*` protected routes
- Public routes: `GET /health`, `POST /webhooks/stripe` (API key to be added with app code)
- CORS aligned with Amplify / localhost origins
- Access logging to CloudWatch Logs
- X-Ray tracing enabled on stage and Lambdas

**Custom domain (optional):** Route 53 stack provisions ACM certificate and `api.{domain}` alias.

### 4.3 Authentication – Amazon Cognito

- Email sign-in, self-service sign-up
- OAuth 2.0 authorization code flow for SPA
- Resource server scopes: `read`, `write`
- Custom attributes: `tenantId`, `subscriptionTier`
- MFA: optional (dev/staging), required (prod)
- Hosted UI domain: `{app}-auth-{env}`

### 4.4 Compute – AWS Lambda

| Function | Responsibility (application phase) |
|----------|--------------------------------------|
| api-handler | Health, routing helpers |
| auth-handler | Profile, Cognito callbacks |
| project-handler | CRUD projects |
| conversation-handler | AI chat threads |
| deployment-handler | Publish to S3 / CDN |
| domain-handler | Custom domain verification |
| site-generator | AI HTML/asset generation |
| webhook-handler | Stripe billing webhooks |

**Current state:** inline placeholder returning HTTP 501.

### 4.5 Orchestration

**Amazon EventBridge (custom bus `web-builder.saas-{env}`)**

| Rule | Pattern | Target |
|------|---------|--------|
| ProjectCreated | `detail-type: ProjectCreated` | project-handler |
| SiteGenerationRequested | `detail-type: SiteGenerationRequested` | Step Functions |

**AWS Step Functions – `site-generation-workflow`**

```
ValidateProject (Lambda) → GenerateSite (Lambda) → DeploySite (Lambda)
```

Extend with parallel states, error handling, and human approval when AI workflows mature.

### 4.6 Data – Amazon DynamoDB

Single-table-style **entity tables** (one table per aggregate) with PAY_PER_REQUEST billing.

See infrastructure README for key design and GSI list.

**Streams**

- `Users`, `Projects`: NEW_AND_OLD_IMAGES (sync, workflows)
- `AuditLogs`: NEW_IMAGE (compliance pipelines)

### 4.7 Object storage – Amazon S3

| Bucket | Purpose |
|--------|---------|
| assets | User uploads, media |
| generated-sites | AI-generated HTML/assets per version |
| deployments | Published site bundles |
| audit-logs | Long-term audit archive |

All buckets: encryption at rest, block public access, TLS-only policies.

### 4.8 DNS – Route 53 & ACM

When `WB_DOMAIN_NAME` is set:

- Uses existing hosted zone or creates a new one
- Issues ACM certificate for `api.{domain}`
- Maps API Gateway custom domain with A alias record

Customer sites / custom domains for generated websites are stored in the **Domains** table and wired in a later phase (CloudFront + ACM per tenant).

## 5. Data model (logical)

```mermaid
erDiagram
  Users ||--o{ Projects : owns
  Projects ||--o{ Conversations : has
  Projects ||--o{ GeneratedSites : has
  Projects ||--o{ Deployments : has
  Projects ||--o{ Domains : has
  Users ||--o{ Subscriptions : has
  Templates ||--o{ Projects : inspires
  Users ||--o{ AuditLogs : generates
```

## 6. Security architecture

### 6.1 Identity & access

- End users authenticate via Cognito; API Gateway validates JWTs
- Lambda execution roles follow least privilege (`lib/iam/`)
- No long-lived access keys in Lambda environment
- SSM parameters for non-secret configuration discovery

### 6.2 Network & transport

- HTTPS only (API Gateway, S3 bucket policies)
- Regional API endpoint

### 6.3 Data protection

- DynamoDB encryption (AWS owned key)
- S3 SSE-S3 (upgrade to KMS CMK in prod hardening)
- Cognito advanced security (enable in production tuning)

### 6.4 Observability

- CloudWatch Logs for Lambda and API access logs
- X-Ray on API stage, Lambdas, Step Functions
- AuditLogs DynamoDB table + S3 audit bucket

### 6.5 Future hardening (application phase)

- AWS WAF on API Gateway (`enableWaf` flag in staging/prod config)
- API keys / signature verification for Stripe webhooks
- Secrets Manager for LLM API keys
- VPC endpoints if private resources are introduced

## 7. Deployment model

### 7.1 CDK stacks & dependencies

```
┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│  DynamoDB   │  │   Cognito   │  │     S3      │
└──────┬──────┘  └──────┬──────┘  └──────┬──────┘
       │                │                │
       └────────────────┼────────────────┘
                        ▼
                 ┌─────────────┐
                 │   Lambda    │
                 │ + EventBridge│
                 │ + Step Fn   │
                 └──────┬──────┘
                        ▼
                 ┌─────────────┐
                 │ API Gateway │
                 └──────┬──────┘
            ┌───────────┴───────────┐
            ▼                       ▼
     ┌─────────────┐         ┌─────────────┐
     │  Route 53   │         │   Amplify   │
     │ (optional)  │         │             │
     └─────────────┘         └─────────────┘
```

### 7.2 Environments

| Environment | Purpose |
|-------------|---------|
| dev | Developer sandboxes, destroy-friendly |
| staging | Pre-production integration |
| prod | Live tenants, retention & MFA enforced |

Configuration: `lib/config/environments.ts` + CDK context `env`.

### 7.3 State & outputs

- CloudFormation state per stack
- Cross-stack values exported to **SSM Parameter Store** under `/web-builder/{env}/`

## 8. Key user flows (target state)

### 8.1 Sign up / sign in

1. User signs up in Cognito (via Amplify-hosted UI or embedded SPA)
2. SPA receives tokens; calls `GET /v1/...` with `Authorization: Bearer {jwt}`
3. API Gateway Cognito authorizer validates token
4. auth-handler syncs user record to **Users** table

### 8.2 AI site generation

1. User sends message → `POST /v1/projects/{id}/conversations`
2. conversation-handler persists turn, emits `SiteGenerationRequested` to EventBridge
3. Step Functions runs validate → generate → deploy
4. site-generator writes to **GeneratedSites** + S3 generated-sites bucket
5. deployment-handler records **Deployments** and publishes artifacts

### 8.3 Custom domain

1. User registers domain in **Domains** table via domain-handler
2. DNS verification records returned to UI
3. Future: ACM + CloudFront distribution per site (not in infra phase 1)

## 9. Cost & scaling considerations

- DynamoDB on-demand: pay per request; monitor hot partitions on GSIs
- Lambda: arm64 migration recommended in app phase for cost
- S3 lifecycle on generated-sites and audit-logs reduces storage cost
- Step Functions: standard workflow; express for high-volume if needed

## 10. Technology alignment

| Requirement | Implementation |
|-------------|----------------|
| Next.js 15, TypeScript, Tailwind, shadcn | Amplify WEB_COMPUTE (app repo TBD) |
| Lambda, API Gateway, DynamoDB, Cognito, S3 | CDK stacks |
| Route 53 | Optional API custom domain stack |
| Step Functions, EventBridge | Lambda stack |
| AWS CDK v2 TypeScript | This package |

## 11. Appendix – SSM parameter map

| Parameter suffix | Example value |
|------------------|-----------------|
| `api/url` | `https://{id}.execute-api.{region}.amazonaws.com/dev/` |
| `cognito/userPoolId` | `us-east-1_xxxxx` |
| `cognito/clientId` | Client ID |
| `dynamodb/Projects/arn` | Table ARN |
| `lambda/api-handler/arn` | Function ARN |
| `events/busName` | Event bus name |
| `sfn/siteGenerationArn` | State machine ARN |
| `amplify/appId` | Amplify app ID |

---

*Document version: 1.0 – Infrastructure foundation*
