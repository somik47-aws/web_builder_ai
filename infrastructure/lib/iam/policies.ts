import { Effect, PolicyStatement } from 'aws-cdk-lib/aws-iam';

/** DynamoDB read/write scoped to table ARNs */
export function dynamoDbTablePolicy(tableArns: string[]): PolicyStatement {
  return new PolicyStatement({
    sid: 'DynamoDbTableAccess',
    effect: Effect.ALLOW,
    actions: [
      'dynamodb:GetItem',
      'dynamodb:PutItem',
      'dynamodb:UpdateItem',
      'dynamodb:DeleteItem',
      'dynamodb:Query',
      'dynamodb:Scan',
      'dynamodb:BatchGetItem',
      'dynamodb:BatchWriteItem',
      'dynamodb:ConditionCheckItem',
    ],
    resources: [
      ...tableArns,
      ...tableArns.map((arn) => `${arn}/index/*`),
    ],
  });
}

/** S3 object access for application buckets */
export function s3BucketPolicy(bucketArns: string[]): PolicyStatement {
  return new PolicyStatement({
    sid: 'S3BucketAccess',
    effect: Effect.ALLOW,
    actions: [
      's3:GetObject',
      's3:PutObject',
      's3:DeleteObject',
      's3:ListBucket',
      's3:GetObjectVersion',
      's3:PutObjectAcl',
    ],
    resources: bucketArns.flatMap((arn) => [arn, `${arn}/*`]),
  });
}

/** EventBridge publish to custom bus */
export function eventBridgePublishPolicy(eventBusArn: string): PolicyStatement {
  return new PolicyStatement({
    sid: 'EventBridgePublish',
    effect: Effect.ALLOW,
    actions: ['events:PutEvents'],
    resources: [eventBusArn],
  });
}

/** Step Functions execution for site generation workflow */
export function stepFunctionsExecutionPolicy(stateMachineArn: string): PolicyStatement {
  return new PolicyStatement({
    sid: 'StepFunctionsExecution',
    effect: Effect.ALLOW,
    actions: [
      'states:StartExecution',
      'states:DescribeExecution',
      'states:StopExecution',
    ],
    resources: [stateMachineArn, `${stateMachineArn.replace(':stateMachine:', ':execution:')}:*`],
  });
}

/** Cognito admin operations for auth handler */
export function cognitoAdminPolicy(userPoolArn: string): PolicyStatement {
  return new PolicyStatement({
    sid: 'CognitoAdminAccess',
    effect: Effect.ALLOW,
    actions: [
      'cognito-idp:AdminGetUser',
      'cognito-idp:AdminUpdateUserAttributes',
      'cognito-idp:AdminListGroupsForUser',
      'cognito-idp:AdminCreateUser',
    ],
    resources: [userPoolArn],
  });
}

/** Cognito user-auth API calls (signup, login, refresh, password reset) */
export function cognitoAuthPolicy(userPoolArn: string): PolicyStatement {
  return new PolicyStatement({
    sid: 'CognitoAuthAccess',
    effect: Effect.ALLOW,
    actions: [
      'cognito-idp:SignUp',
      'cognito-idp:ConfirmSignUp',
      'cognito-idp:ResendConfirmationCode',
      'cognito-idp:InitiateAuth',
      'cognito-idp:RespondToAuthChallenge',
      'cognito-idp:ForgotPassword',
      'cognito-idp:ConfirmForgotPassword',
      'cognito-idp:GlobalSignOut',
      'cognito-idp:RevokeToken',
      'cognito-idp:GetUser',
    ],
    resources: [userPoolArn],
  });
}

/** CloudWatch Logs for Lambda */
export function lambdaLoggingPolicy(): PolicyStatement {
  return new PolicyStatement({
    sid: 'CloudWatchLogs',
    effect: Effect.ALLOW,
    actions: [
      'logs:CreateLogGroup',
      'logs:CreateLogStream',
      'logs:PutLogEvents',
    ],
    resources: ['arn:aws:logs:*:*:*'],
  });
}

/** X-Ray tracing (optional, enabled on functions) */
export function xRayTracingPolicy(): PolicyStatement {
  return new PolicyStatement({
    sid: 'XRayTracing',
    effect: Effect.ALLOW,
    actions: [
      'xray:PutTraceSegments',
      'xray:PutTelemetryRecords',
    ],
    resources: ['*'],
  });
}

/** SSM read for runtime configuration */
export function ssmReadPolicy(parameterPrefix: string): PolicyStatement {
  return new PolicyStatement({
    sid: 'SsmParameterRead',
    effect: Effect.ALLOW,
    actions: ['ssm:GetParameter', 'ssm:GetParameters', 'ssm:GetParametersByPath'],
    resources: [`arn:aws:ssm:*:*:parameter${parameterPrefix}/*`],
  });
}
