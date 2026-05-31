import * as cdk from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import { APP_NAME_KEBAB, LAMBDA_NAMES } from '../config/constants';
import { exportToSsm } from '../constructs/ssm-export';
import { stackName } from '../config/environments';
import { BaseStackProps, ApiGatewayStackOutputs } from '../types/stack-props';

export interface ApiGatewayStackProps extends BaseStackProps {
  readonly functions: Record<string, lambda.IFunction>;
  readonly userPool: cognito.IUserPool;
}

export class ApiGatewayStack extends cdk.Stack implements ApiGatewayStackOutputs {
  public readonly restApi: apigateway.RestApi;
  public readonly apiUrl: string;

  constructor(scope: Construct, id: string, props: ApiGatewayStackProps) {
    super(scope, id, props);
    const { config } = props;

    cdk.Tags.of(this).add('Stack', 'ApiGateway');

    const accessLogGroup = new logs.LogGroup(this, 'ApiAccessLogs', {
      logGroupName: `/aws/apigateway/${APP_NAME_KEBAB}-${config.envName}`,
      retention: config.logRetentionDays === 7
        ? logs.RetentionDays.ONE_WEEK
        : config.logRetentionDays === 30
          ? logs.RetentionDays.ONE_MONTH
          : logs.RetentionDays.THREE_MONTHS,
      removalPolicy: config.removalPolicy,
    });

    this.restApi = new apigateway.RestApi(this, 'RestApi', {
      restApiName: `${APP_NAME_KEBAB}-api-${config.envName}`,
      description: 'AI Website Builder REST API',
      deployOptions: {
        stageName: config.envName,
        tracingEnabled: true,
        metricsEnabled: true,
        loggingLevel: apigateway.MethodLoggingLevel.INFO,
        dataTraceEnabled: config.envName !== 'prod',
        accessLogDestination: new apigateway.LogGroupLogDestination(accessLogGroup),
        accessLogFormat: apigateway.AccessLogFormat.jsonWithStandardFields(),
        throttlingBurstLimit: config.envName === 'prod' ? 5000 : 500,
        throttlingRateLimit: config.envName === 'prod' ? 2000 : 200,
      },
      defaultCorsPreflightOptions: {
        allowOrigins: config.cognitoCallbackUrls.map((u) => new URL(u).origin),
        allowMethods: apigateway.Cors.ALL_METHODS,
        allowHeaders: [
          'Content-Type',
          'Authorization',
          'X-Amz-Date',
          'X-Api-Key',
          'X-Amz-Security-Token',
        ],
        allowCredentials: true,
      },
    });

    const authorizer = new apigateway.CognitoUserPoolsAuthorizer(this, 'CognitoAuthorizer', {
      cognitoUserPools: [props.userPool],
      authorizerName: `${APP_NAME_KEBAB}-cognito-${config.envName}`,
      identitySource: 'method.request.header.Authorization',
    });

    const apiHandler = props.functions[LAMBDA_NAMES.API_HANDLER];
    const authHandler = props.functions[LAMBDA_NAMES.AUTH_HANDLER];
    const projectHandler = props.functions[LAMBDA_NAMES.PROJECT_HANDLER];
    const conversationHandler = props.functions[LAMBDA_NAMES.CONVERSATION_HANDLER];
    const deploymentHandler = props.functions[LAMBDA_NAMES.DEPLOYMENT_HANDLER];
    const domainHandler = props.functions[LAMBDA_NAMES.DOMAIN_HANDLER];
    const webhookHandler = props.functions[LAMBDA_NAMES.WEBHOOK_HANDLER];

    const lambdaIntegration = (fn: lambda.IFunction) =>
      new apigateway.LambdaIntegration(fn, { proxy: true });

    const protectedMethod = (
      resource: apigateway.IResource,
      method: string,
      fn: lambda.IFunction,
    ) => {
      resource.addMethod(method, lambdaIntegration(fn), {
        authorizer,
        authorizationType: apigateway.AuthorizationType.COGNITO,
      });
    };

    // Health (public)
    const health = this.restApi.root.addResource('health');
    health.addMethod('GET', lambdaIntegration(apiHandler));

    // Auth routes (public + protected)
    const auth = this.restApi.root.addResource('auth');
    ['signup', 'login', 'verify-email', 'refresh', 'logout', 'sync'].forEach((segment) => {
      auth.addResource(segment).addMethod('POST', lambdaIntegration(authHandler));
    });
    const forgotPassword = auth.addResource('forgot-password');
    forgotPassword.addMethod('POST', lambdaIntegration(authHandler));
    forgotPassword.addResource('confirm').addMethod('POST', lambdaIntegration(authHandler));
    auth.addResource('profile').addMethod('GET', lambdaIntegration(authHandler), {
      authorizer,
      authorizationType: apigateway.AuthorizationType.COGNITO,
    });

    // v1 API
    const v1 = this.restApi.root.addResource('v1');

    const projects = v1.addResource('projects');
    protectedMethod(projects, 'GET', projectHandler);
    protectedMethod(projects, 'POST', projectHandler);
    const projectById = projects.addResource('{projectId}');
    protectedMethod(projectById, 'GET', projectHandler);
    protectedMethod(projectById, 'PUT', projectHandler);
    protectedMethod(projectById, 'DELETE', projectHandler);

    const conversations = projectById.addResource('conversations');
    protectedMethod(conversations, 'GET', conversationHandler);
    protectedMethod(conversations, 'POST', conversationHandler);

    const deployments = projectById.addResource('deployments');
    protectedMethod(deployments, 'GET', deploymentHandler);
    protectedMethod(deployments, 'POST', deploymentHandler);

    const domains = v1.addResource('domains');
    protectedMethod(domains, 'GET', domainHandler);
    protectedMethod(domains, 'POST', domainHandler);

    // Webhooks (API key – configure when application code is added)
    const webhooks = this.restApi.root.addResource('webhooks');
    webhooks.addResource('stripe').addMethod('POST', lambdaIntegration(webhookHandler));

    this.apiUrl = this.restApi.url;

    exportToSsm(this, config, 'api/url', this.apiUrl);
    exportToSsm(this, config, 'api/restApiId', this.restApi.restApiId);

    new cdk.CfnOutput(this, 'ApiUrl', { value: this.apiUrl });
    new cdk.CfnOutput(this, 'RestApiId', { value: this.restApi.restApiId });

    Object.entries(config.tags).forEach(([key, value]) => {
      cdk.Tags.of(this).add(key, value);
    });
  }
}

export function createApiGatewayStack(
  app: cdk.App,
  props: ApiGatewayStackProps,
): ApiGatewayStack {
  return new ApiGatewayStack(app, stackName('api', props.config), props);
}
