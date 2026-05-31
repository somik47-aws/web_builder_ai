import { Duration } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';
import {
  cognitoAdminPolicy,
  cognitoAuthPolicy,
  dynamoDbTablePolicy,
  eventBridgePublishPolicy,
  lambdaLoggingPolicy,
  s3BucketPolicy,
  ssmReadPolicy,
  stepFunctionsExecutionPolicy,
  xRayTracingPolicy,
} from './policies';
import { SSM_PREFIX } from '../config/constants';

export interface LambdaRoleProps {
  readonly roleName: string;
  readonly tableArns: string[];
  readonly bucketArns: string[];
  readonly eventBusArn?: string;
  readonly stateMachineArn?: string;
  readonly userPoolArn?: string;
  readonly includeCognitoAdmin?: boolean;
  readonly includeCognitoAuth?: boolean;
}

/**
 * Creates a least-privilege IAM role for a Lambda function placeholder.
 * Policies are composed from shared builders in policies.ts.
 */
export function createLambdaExecutionRole(
  scope: Construct,
  id: string,
  props: LambdaRoleProps,
): iam.Role {
  const role = new iam.Role(scope, id, {
    roleName: props.roleName,
    assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
    description: `Execution role for ${props.roleName}`,
  });

  role.addToPolicy(lambdaLoggingPolicy());
  role.addToPolicy(xRayTracingPolicy());
  role.addToPolicy(ssmReadPolicy(SSM_PREFIX));

  if (props.tableArns.length > 0) {
    role.addToPolicy(dynamoDbTablePolicy(props.tableArns));
  }

  if (props.bucketArns.length > 0) {
    role.addToPolicy(s3BucketPolicy(props.bucketArns));
  }

  if (props.eventBusArn) {
    role.addToPolicy(eventBridgePublishPolicy(props.eventBusArn));
  }

  if (props.stateMachineArn) {
    role.addToPolicy(stepFunctionsExecutionPolicy(props.stateMachineArn));
  }

  if (props.includeCognitoAdmin && props.userPoolArn) {
    role.addToPolicy(cognitoAdminPolicy(props.userPoolArn));
  }

  if (props.includeCognitoAuth && props.userPoolArn) {
    role.addToPolicy(cognitoAuthPolicy(props.userPoolArn));
  }

  return role;
}

/** Standard Lambda function props shared across placeholder functions */
export function placeholderLambdaProps(
  role: iam.IRole,
  memorySize: number,
  timeoutSeconds: number,
): Pick<lambda.FunctionProps, 'runtime' | 'handler' | 'code' | 'role' | 'memorySize' | 'timeout' | 'tracing'> {
  return {
    runtime: lambda.Runtime.NODEJS_20_X,
    handler: 'index.handler',
    code: lambda.Code.fromInline(`
      exports.handler = async (event) => {
        console.log('Placeholder handler – replace with application code', JSON.stringify(event));
        return { statusCode: 501, body: JSON.stringify({ message: 'Not implemented' }) };
      };
    `),
    role,
    memorySize,
    timeout: Duration.seconds(timeoutSeconds),
    tracing: lambda.Tracing.ACTIVE,
  };
}
