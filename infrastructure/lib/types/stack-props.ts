import { StackProps } from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as events from 'aws-cdk-lib/aws-events';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import { EnvironmentConfig } from '../config/environments';

export interface BaseStackProps extends StackProps {
  readonly config: EnvironmentConfig;
}

export interface DynamoDbStackOutputs {
  readonly tables: Record<string, dynamodb.ITable>;
}

export interface CognitoStackOutputs {
  readonly userPool: cognito.IUserPool;
  readonly userPoolClient: cognito.IUserPoolClient;
  readonly userPoolId: string;
  readonly userPoolClientId: string;
}

export interface S3StackOutputs {
  readonly assetsBucket: s3.IBucket;
  readonly generatedSitesBucket: s3.IBucket;
  readonly deploymentsBucket: s3.IBucket;
  readonly auditLogsBucket: s3.IBucket;
}

export interface LambdaStackOutputs {
  readonly functions: Record<string, lambda.IFunction>;
  readonly eventBus: events.IEventBus;
  readonly siteGenerationStateMachine: sfn.IStateMachine;
}

export interface ApiGatewayStackOutputs {
  readonly restApi: apigateway.RestApi;
  readonly apiUrl: string;
}

export interface Route53StackOutputs {
  readonly hostedZone?: route53.IHostedZone;
  readonly apiDomainName?: string;
}

export interface AmplifyStackOutputs {
  readonly appId: string;
  readonly defaultDomain: string;
}
