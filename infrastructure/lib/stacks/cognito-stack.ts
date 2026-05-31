import * as cdk from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';
import { APP_NAME, APP_NAME_KEBAB } from '../config/constants';
import { exportToSsm } from '../constructs/ssm-export';
import { stackName } from '../config/environments';
import { BaseStackProps, CognitoStackOutputs } from '../types/stack-props';

export class CognitoStack extends cdk.Stack implements CognitoStackOutputs {
  public readonly userPool: cognito.UserPool;
  public readonly userPoolClient: cognito.UserPoolClient;
  public readonly userPoolId: string;
  public readonly userPoolClientId: string;
  public readonly cognitoDomainUrl: string;

  constructor(scope: Construct, id: string, props: BaseStackProps) {
    super(scope, id, props);
    const { config } = props;

    cdk.Tags.of(this).add('Stack', 'Cognito');

    this.userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `${APP_NAME}-${config.envName}-users`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: {
        email: { required: true, mutable: true },
        givenName: { required: false, mutable: true },
        familyName: { required: false, mutable: true },
      },
      customAttributes: {
        tenantId: new cognito.StringAttribute({ mutable: true }),
        subscriptionTier: new cognito.StringAttribute({ mutable: true }),
      },
      passwordPolicy: {
        minLength: 12,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      mfa: config.envName === 'prod' ? cognito.Mfa.REQUIRED : cognito.Mfa.OPTIONAL,
      mfaSecondFactor: { sms: false, otp: true },
      removalPolicy: config.removalPolicy,
      deviceTracking: {
        challengeRequiredOnNewDevice: config.envName === 'prod',
        deviceOnlyRememberedOnUserPrompt: true,
      },
    });

    const resourceServer = this.userPool.addResourceServer('ApiResourceServer', {
      identifier: `${APP_NAME_KEBAB}-api`,
      scopes: [
        new cognito.ResourceServerScope({
          scopeName: 'read',
          scopeDescription: 'Read access to API resources',
        }),
        new cognito.ResourceServerScope({
          scopeName: 'write',
          scopeDescription: 'Write access to API resources',
        }),
      ],
    });

    const googleClientId = process.env.WB_GOOGLE_CLIENT_ID;
    const googleClientSecret = process.env.WB_GOOGLE_CLIENT_SECRET;

    if (googleClientId && googleClientSecret) {
      const googleProvider = new cognito.UserPoolIdentityProviderGoogle(this, 'GoogleProvider', {
        clientId: googleClientId,
        clientSecretValue: cdk.SecretValue.unsafePlainText(googleClientSecret),
        userPool: this.userPool,
        scopes: ['openid', 'email', 'profile'],
        attributeMapping: {
          email: cognito.ProviderAttribute.GOOGLE_EMAIL,
          givenName: cognito.ProviderAttribute.GOOGLE_GIVEN_NAME,
          familyName: cognito.ProviderAttribute.GOOGLE_FAMILY_NAME,
          profilePicture: cognito.ProviderAttribute.GOOGLE_PICTURE,
        },
      });

      this.userPoolClient = this.userPool.addClient('WebClient', {
        userPoolClientName: `${APP_NAME}-${config.envName}-web-client`,
        authFlows: {
          userPassword: true,
          userSrp: true,
        },
        oAuth: {
          flows: { authorizationCodeGrant: true },
          scopes: [
            cognito.OAuthScope.EMAIL,
            cognito.OAuthScope.OPENID,
            cognito.OAuthScope.PROFILE,
            cognito.OAuthScope.resourceServer(
              resourceServer,
              new cognito.ResourceServerScope({ scopeName: 'read', scopeDescription: 'Read' }),
            ),
            cognito.OAuthScope.resourceServer(
              resourceServer,
              new cognito.ResourceServerScope({ scopeName: 'write', scopeDescription: 'Write' }),
            ),
          ],
          callbackUrls: config.cognitoCallbackUrls,
          logoutUrls: config.cognitoLogoutUrls,
        },
        supportedIdentityProviders: [
          cognito.UserPoolClientIdentityProvider.COGNITO,
          cognito.UserPoolClientIdentityProvider.GOOGLE,
        ],
        generateSecret: false,
        preventUserExistenceErrors: true,
        accessTokenValidity: cdk.Duration.hours(1),
        idTokenValidity: cdk.Duration.hours(1),
        refreshTokenValidity: cdk.Duration.days(30),
      });

      this.userPoolClient.node.addDependency(googleProvider);
    } else {
      this.userPoolClient = this.userPool.addClient('WebClient', {
        userPoolClientName: `${APP_NAME}-${config.envName}-web-client`,
        authFlows: {
          userPassword: true,
          userSrp: true,
        },
        oAuth: {
          flows: { authorizationCodeGrant: true },
          scopes: [
            cognito.OAuthScope.EMAIL,
            cognito.OAuthScope.OPENID,
            cognito.OAuthScope.PROFILE,
            cognito.OAuthScope.resourceServer(
              resourceServer,
              new cognito.ResourceServerScope({ scopeName: 'read', scopeDescription: 'Read' }),
            ),
            cognito.OAuthScope.resourceServer(
              resourceServer,
              new cognito.ResourceServerScope({ scopeName: 'write', scopeDescription: 'Write' }),
            ),
          ],
          callbackUrls: config.cognitoCallbackUrls,
          logoutUrls: config.cognitoLogoutUrls,
        },
        generateSecret: false,
        preventUserExistenceErrors: true,
        accessTokenValidity: cdk.Duration.hours(1),
        idTokenValidity: cdk.Duration.hours(1),
        refreshTokenValidity: cdk.Duration.days(30),
      });
    }

    const domainPrefix = `${APP_NAME_KEBAB}-${config.envName}`.toLowerCase();
    const userPoolDomain = this.userPool.addDomain('CognitoDomain', {
      cognitoDomain: { domainPrefix },
    });
    this.cognitoDomainUrl = `https://${domainPrefix}.auth.${this.region}.amazoncognito.com`;
    userPoolDomain.node.addDependency(this.userPoolClient);

    this.userPoolId = this.userPool.userPoolId;
    this.userPoolClientId = this.userPoolClient.userPoolClientId;

    exportToSsm(this, config, 'cognito/userPoolId', this.userPoolId);
    exportToSsm(this, config, 'cognito/userPoolArn', this.userPool.userPoolArn);
    exportToSsm(this, config, 'cognito/clientId', this.userPoolClientId);
    exportToSsm(this, config, 'cognito/issuer', `https://cognito-idp.${this.region}.amazonaws.com/${this.userPoolId}`);
    exportToSsm(this, config, 'cognito/domain', this.cognitoDomainUrl);

    new cdk.CfnOutput(this, 'UserPoolId', { value: this.userPoolId });
    new cdk.CfnOutput(this, 'UserPoolClientId', { value: this.userPoolClientId });
    new cdk.CfnOutput(this, 'CognitoDomain', { value: `${domainPrefix}.auth.${this.region}.amazoncognito.com` });

    Object.entries(config.tags).forEach(([key, value]) => {
      cdk.Tags.of(this).add(key, value);
    });
  }
}

export function createCognitoStack(app: cdk.App, props: BaseStackProps): CognitoStack {
  return new CognitoStack(app, stackName('cognito', props.config), props);
}
