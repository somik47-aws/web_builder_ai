import { execSync } from 'child_process';
import type { Environment } from 'aws-cdk-lib';

/**
 * Resolves AWS account and region for CDK deploy/synth.
 * Order: CDK_DEFAULT_* → AWS_ACCOUNT_ID / AWS_REGION → `aws sts get-caller-identity`
 */
export function resolveAwsEnvironment(): Environment {
  const region =
    process.env.CDK_DEFAULT_REGION ??
    process.env.AWS_REGION ??
    process.env.AWS_DEFAULT_REGION ??
    'us-east-1';

  let account =
    process.env.CDK_DEFAULT_ACCOUNT ??
    process.env.AWS_ACCOUNT_ID;

  if (!account) {
    account = tryResolveAccountFromCli();
  }

  if (!account) {
    throw new Error(
      [
        'Unable to resolve AWS account to use.',
        '',
        'Do one of the following:',
        '',
        '1) Export account/region (recommended):',
        '   export CDK_DEFAULT_ACCOUNT=$(aws sts get-caller-identity --query Account --output text)',
        '   export CDK_DEFAULT_REGION=us-east-1',
        '',
        '2) Configure AWS CLI credentials:',
        '   aws configure',
        '',
        '3) Set explicitly in infrastructure/config/dev.env and source it:',
        '   export CDK_DEFAULT_ACCOUNT=123456789012',
        '   export CDK_DEFAULT_REGION=us-east-1',
        '',
        'Then run: npm run deploy:dev',
      ].join('\n'),
    );
  }

  return { account, region };
}

function tryResolveAccountFromCli(): string | undefined {
  try {
    const output = execSync('aws sts get-caller-identity --output json', {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const identity = JSON.parse(output) as { Account?: string };
    return identity.Account;
  } catch {
    return undefined;
  }
}
