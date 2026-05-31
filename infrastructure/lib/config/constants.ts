/** Resource naming prefix for all stacks */
export const APP_NAME = 'WebBuilder';
export const APP_NAME_KEBAB = 'web-builder';

/** SSM parameter path prefix for cross-stack exports */
export const SSM_PREFIX = `/web-builder`;

/** DynamoDB table names (logical) */
export const TABLE_NAMES = {
  USERS: 'Users',
  PROJECTS: 'Projects',
  CONVERSATIONS: 'Conversations',
  DOMAINS: 'Domains',
  DEPLOYMENTS: 'Deployments',
  GENERATED_SITES: 'GeneratedSites',
  SUBSCRIPTIONS: 'Subscriptions',
  TEMPLATES: 'Templates',
  AUDIT_LOGS: 'AuditLogs',
} as const;

/** Lambda function identifiers (placeholders until application code is added) */
export const LAMBDA_NAMES = {
  API_HANDLER: 'api-handler',
  AUTH_HANDLER: 'auth-handler',
  PROJECT_HANDLER: 'project-handler',
  CONVERSATION_HANDLER: 'conversation-handler',
  DEPLOYMENT_HANDLER: 'deployment-handler',
  DOMAIN_HANDLER: 'domain-handler',
  SITE_GENERATOR: 'site-generator',
  WEBHOOK_HANDLER: 'webhook-handler',
} as const;

/** EventBridge source namespace */
export const EVENT_SOURCE = 'web-builder.saas';

/** Step Functions state machine name */
export const SITE_GENERATION_STATE_MACHINE = 'site-generation-workflow';
