import { RemovalPolicy } from 'aws-cdk-lib';
import { APP_NAME_KEBAB } from './constants';

export type EnvironmentName = 'dev' | 'staging' | 'prod';

export interface EnvironmentConfig {
  readonly envName: EnvironmentName;
  readonly account?: string;
  readonly region: string;
  readonly removalPolicy: RemovalPolicy;
  readonly pointInTimeRecovery: boolean;
  readonly deletionProtection: boolean;
  readonly domainName?: string;
  readonly apiSubdomain: string;
  readonly appSubdomain: string;
  readonly hostedZoneId?: string;
  readonly cognitoCallbackUrls: string[];
  readonly cognitoLogoutUrls: string[];
  readonly enableWaf: boolean;
  readonly logRetentionDays: number;
  readonly lambdaMemorySize: number;
  readonly lambdaTimeoutSeconds: number;
  readonly tags: Record<string, string>;
}

const baseTags = (envName: EnvironmentName): Record<string, string> => ({
  Project: APP_NAME_KEBAB,
  Environment: envName,
  ManagedBy: 'cdk',
  Application: 'ai-website-builder',
});

const devConfig = (): EnvironmentConfig => ({
  envName: 'dev',
  region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1',
  account: process.env.CDK_DEFAULT_ACCOUNT,
  removalPolicy: RemovalPolicy.DESTROY,
  pointInTimeRecovery: false,
  deletionProtection: false,
  apiSubdomain: 'api-dev',
  appSubdomain: 'app-dev',
  cognitoCallbackUrls: ['http://localhost:3000/auth/callback'],
  cognitoLogoutUrls: ['http://localhost:3000'],
  enableWaf: false,
  logRetentionDays: 7,
  lambdaMemorySize: 256,
  lambdaTimeoutSeconds: 30,
  tags: baseTags('dev'),
});

const stagingConfig = (): EnvironmentConfig => ({
  envName: 'staging',
  region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1',
  account: process.env.CDK_DEFAULT_ACCOUNT,
  removalPolicy: RemovalPolicy.RETAIN,
  pointInTimeRecovery: true,
  deletionProtection: false,
  domainName: process.env.WB_DOMAIN_NAME,
  apiSubdomain: 'api-staging',
  appSubdomain: 'app-staging',
  hostedZoneId: process.env.WB_HOSTED_ZONE_ID,
  cognitoCallbackUrls: [
    'https://app-staging.example.com/auth/callback',
  ],
  cognitoLogoutUrls: ['https://app-staging.example.com'],
  enableWaf: true,
  logRetentionDays: 30,
  lambdaMemorySize: 512,
  lambdaTimeoutSeconds: 60,
  tags: baseTags('staging'),
});

const prodConfig = (): EnvironmentConfig => ({
  envName: 'prod',
  region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1',
  account: process.env.CDK_DEFAULT_ACCOUNT,
  removalPolicy: RemovalPolicy.RETAIN,
  pointInTimeRecovery: true,
  deletionProtection: true,
  domainName: process.env.WB_DOMAIN_NAME,
  apiSubdomain: 'api',
  appSubdomain: 'app',
  hostedZoneId: process.env.WB_HOSTED_ZONE_ID,
  cognitoCallbackUrls: ['https://app.example.com/auth/callback'],
  cognitoLogoutUrls: ['https://app.example.com'],
  enableWaf: true,
  logRetentionDays: 90,
  lambdaMemorySize: 1024,
  lambdaTimeoutSeconds: 120,
  tags: baseTags('prod'),
});

const configs: Record<EnvironmentName, () => EnvironmentConfig> = {
  dev: devConfig,
  staging: stagingConfig,
  prod: prodConfig,
};

export function resolveEnvironmentName(contextEnv?: string): EnvironmentName {
  const env = (contextEnv ?? 'dev').toLowerCase();
  if (env === 'dev' || env === 'staging' || env === 'prod') {
    return env;
  }
  throw new Error(`Invalid environment "${contextEnv}". Use dev, staging, or prod.`);
}

export function getEnvironmentConfig(envName: EnvironmentName): EnvironmentConfig {
  return configs[envName]();
}

export function stackName(suffix: string, config: EnvironmentConfig): string {
  return `${APP_NAME_KEBAB}-${config.envName}-${suffix}`;
}
