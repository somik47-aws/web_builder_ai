#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { resolveAwsEnvironment } from '../lib/config/aws-env';
import { getEnvironmentConfig, resolveEnvironmentName } from '../lib/config/environments';
import { createCognitoStack } from '../lib/stacks/cognito-stack';
import { createDynamoDbStack } from '../lib/stacks/dynamodb-stack';
import { createS3Stack } from '../lib/stacks/s3-stack';
import { createLambdaStack } from '../lib/stacks/lambda-stack';
import { createApiGatewayStack } from '../lib/stacks/api-gateway-stack';
import { createRoute53Stack } from '../lib/stacks/route53-stack';
import { createAmplifyStack } from '../lib/stacks/amplify-stack';

const app = new cdk.App();

const envName = resolveEnvironmentName(app.node.tryGetContext('env') as string | undefined);
const config = getEnvironmentConfig(envName);

const awsEnv = resolveAwsEnvironment();

const baseProps = { config, env: awsEnv };

// Foundation stacks (no cross-dependencies)
const dynamoDbStack = createDynamoDbStack(app, baseProps);
const cognitoStack = createCognitoStack(app, baseProps);
const s3Stack = createS3Stack(app, baseProps);

// Compute & orchestration
const lambdaStack = createLambdaStack(app, {
  ...baseProps,
  tables: dynamoDbStack.tables,
  assetsBucket: s3Stack.assetsBucket,
  generatedSitesBucket: s3Stack.generatedSitesBucket,
  deploymentsBucket: s3Stack.deploymentsBucket,
  auditLogsBucket: s3Stack.auditLogsBucket,
  userPool: cognitoStack.userPool,
  userPoolClientId: cognitoStack.userPoolClientId,
});
lambdaStack.addDependency(dynamoDbStack);
lambdaStack.addDependency(s3Stack);
lambdaStack.addDependency(cognitoStack);

// API layer
const apiGatewayStack = createApiGatewayStack(app, {
  ...baseProps,
  functions: lambdaStack.functions,
  userPool: cognitoStack.userPool,
});
apiGatewayStack.addDependency(lambdaStack);
apiGatewayStack.addDependency(cognitoStack);

// DNS & TLS (optional – requires WB_DOMAIN_NAME)
const route53Stack = createRoute53Stack(app, {
  ...baseProps,
  restApi: apiGatewayStack.restApi,
});
route53Stack.addDependency(apiGatewayStack);

// Frontend hosting
const amplifyStack = createAmplifyStack(app, {
  ...baseProps,
  apiUrl: apiGatewayStack.apiUrl,
  userPool: cognitoStack.userPool,
  userPoolClient: cognitoStack.userPoolClient,
});
amplifyStack.addDependency(apiGatewayStack);
amplifyStack.addDependency(cognitoStack);

// Apply global tags
Object.entries(config.tags).forEach(([key, value]) => {
  cdk.Tags.of(app).add(key, value);
});

app.synth();
