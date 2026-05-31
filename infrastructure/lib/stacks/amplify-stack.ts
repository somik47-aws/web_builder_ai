import * as cdk from 'aws-cdk-lib';
import * as amplify from '@aws-cdk/aws-amplify-alpha';
import * as codebuild from 'aws-cdk-lib/aws-codebuild';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';
import { APP_NAME, APP_NAME_KEBAB } from '../config/constants';
import { exportToSsm } from '../constructs/ssm-export';
import { stackName } from '../config/environments';
import { BaseStackProps, AmplifyStackOutputs } from '../types/stack-props';

export interface AmplifyStackProps extends BaseStackProps {
  readonly apiUrl: string;
  readonly userPool: cognito.IUserPool;
  readonly userPoolClient: cognito.IUserPoolClient;
}

/**
 * Hosts the Next.js 15 frontend via AWS Amplify Hosting.
 * Repository connection is configured post-deploy (GitHub / GitLab / Bitbucket).
 */
export class AmplifyStack extends cdk.Stack implements AmplifyStackOutputs {
  public readonly appId: string;
  public readonly defaultDomain: string;

  constructor(scope: Construct, id: string, props: AmplifyStackProps) {
    super(scope, id, props);
    const { config } = props;

    cdk.Tags.of(this).add('Stack', 'Amplify');

    const cognitoIssuer = `https://cognito-idp.${this.region}.amazonaws.com/${props.userPool.userPoolId}`;

    // Connect GitHub/GitLab in the Amplify console after deploy, or set WB_AMPLIFY_USE_GITHUB=true
    const useGitHub = process.env.WB_AMPLIFY_USE_GITHUB === 'true';

    const amplifyApp = new amplify.App(this, 'WebApp', {
      appName: `${APP_NAME}-${config.envName}`,
      description: 'AI Website Builder – Next.js 15 frontend',
      platform: amplify.Platform.WEB_COMPUTE,
      ...(useGitHub
        ? {
            sourceCodeProvider: new amplify.GitHubSourceCodeProvider({
              owner: process.env.WB_GITHUB_OWNER ?? 'your-org',
              repository: process.env.WB_GITHUB_REPO ?? 'web-builder-ai',
              oauthToken: cdk.SecretValue.secretsManager(
                process.env.WB_GITHUB_TOKEN_SECRET_NAME ?? `${APP_NAME_KEBAB}/github-token`,
                { jsonField: 'token' },
              ),
            }),
          }
        : {}),
      environmentVariables: {
        NEXT_PUBLIC_ENV: config.envName,
        NEXT_PUBLIC_API_URL: props.apiUrl,
        NEXT_PUBLIC_COGNITO_USER_POOL_ID: props.userPool.userPoolId,
        NEXT_PUBLIC_COGNITO_CLIENT_ID: props.userPoolClient.userPoolClientId,
        NEXT_PUBLIC_COGNITO_REGION: this.region,
        NEXT_PUBLIC_COGNITO_ISSUER: cognitoIssuer,
      },
      customRules: [amplify.CustomRule.SINGLE_PAGE_APPLICATION_REDIRECT],
      autoBranchDeletion: config.envName === 'dev',
      buildSpec: codebuild.BuildSpec.fromObjectToYaml({
        version: 1,
        frontend: {
          phases: {
            preBuild: {
              commands: ['npm ci'],
            },
            build: {
              commands: ['npm run build'],
            },
          },
          artifacts: {
            baseDirectory: '.next',
            files: ['**/*'],
          },
          cache: {
            paths: ['node_modules/**/*'],
          },
        },
      }),
    });

    const branch = amplifyApp.addBranch(config.envName === 'prod' ? 'main' : config.envName, {
      branchName: config.envName === 'prod' ? 'main' : config.envName,
      autoBuild: true,
      stage: config.envName === 'prod' ? 'PRODUCTION' : 'DEVELOPMENT',
    });

    if (config.domainName) {
      const appDomain = `${config.appSubdomain}.${config.domainName}`;
      amplifyApp.addDomain('CustomDomain', {
        domainName: appDomain,
        enableAutoSubdomain: false,
      });
      exportToSsm(this, config, 'amplify/customDomain', appDomain);
    }

    this.appId = amplifyApp.appId;
    this.defaultDomain = `https://${branch.branchName}.${amplifyApp.appId}.amplifyapp.com`;

    exportToSsm(this, config, 'amplify/appId', this.appId);
    exportToSsm(this, config, 'amplify/defaultDomain', this.defaultDomain);

    new cdk.CfnOutput(this, 'AmplifyAppId', { value: this.appId });
    new cdk.CfnOutput(this, 'AmplifyDefaultDomain', { value: this.defaultDomain });
    new cdk.CfnOutput(this, 'AmplifyBranch', { value: branch.branchName });

    Object.entries(config.tags).forEach(([key, value]) => {
      cdk.Tags.of(this).add(key, value);
    });
  }
}

export function createAmplifyStack(app: cdk.App, props: AmplifyStackProps): AmplifyStack {
  return new AmplifyStack(app, stackName('amplify', props.config), props);
}
