import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaEventSources from 'aws-cdk-lib/aws-lambda-event-sources';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import * as tasks from 'aws-cdk-lib/aws-stepfunctions-tasks';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';
import {
  EVENT_SOURCE,
  LAMBDA_NAMES,
  SITE_GENERATION_STATE_MACHINE,
  TABLE_NAMES,
} from '../config/constants';
import { exportToSsm } from '../constructs/ssm-export';
import { createLambdaExecutionRole, placeholderLambdaProps } from '../iam/roles';
import { stackName } from '../config/environments';
import { BaseStackProps, LambdaStackOutputs } from '../types/stack-props';

export interface LambdaStackProps extends BaseStackProps {
  readonly tables: Record<string, dynamodb.ITable>;
  readonly assetsBucket: s3.IBucket;
  readonly generatedSitesBucket: s3.IBucket;
  readonly deploymentsBucket: s3.IBucket;
  readonly auditLogsBucket: s3.IBucket;
  readonly userPool: cognito.IUserPool;
  readonly userPoolClientId: string;
}

export class LambdaStack extends cdk.Stack implements LambdaStackOutputs {
  public readonly functions: Record<string, lambda.Function>;
  public readonly eventBus: events.EventBus;
  public readonly siteGenerationStateMachine: sfn.StateMachine;

  constructor(scope: Construct, id: string, props: LambdaStackProps) {
    super(scope, id, props);
    const { config } = props;

    cdk.Tags.of(this).add('Stack', 'Lambda');

    const tableArns = Object.values(props.tables).map((t) => t.tableArn);
    const bucketArns = [
      props.assetsBucket.bucketArn,
      props.generatedSitesBucket.bucketArn,
      props.deploymentsBucket.bucketArn,
      props.auditLogsBucket.bucketArn,
    ];

    this.eventBus = new events.EventBus(this, 'ApplicationEventBus', {
      eventBusName: `${EVENT_SOURCE}-${config.envName}`,
    });

    const logRetention = config.logRetentionDays === 7
      ? logs.RetentionDays.ONE_WEEK
      : config.logRetentionDays === 30
        ? logs.RetentionDays.ONE_MONTH
        : logs.RetentionDays.THREE_MONTHS;

    const createFunction = (
      id: string,
      name: string,
      options?: { includeCognitoAdmin?: boolean },
    ): lambda.Function => {
      const role = createLambdaExecutionRole(this, `${id}Role`, {
        roleName: `${name}-${config.envName}`,
        tableArns,
        bucketArns,
        eventBusArn: this.eventBus.eventBusArn,
        userPoolArn: props.userPool.userPoolArn,
        includeCognitoAdmin: options?.includeCognitoAdmin,
      });

      const fn = new lambda.Function(this, id, {
        ...placeholderLambdaProps(role, config.lambdaMemorySize, config.lambdaTimeoutSeconds),
        functionName: `${name}-${config.envName}`,
        description: `Placeholder for ${name} – wire application code later`,
        environment: {
          ENV_NAME: config.envName,
          EVENT_BUS_NAME: this.eventBus.eventBusName,
          USERS_TABLE: props.tables[TABLE_NAMES.USERS]?.tableName ?? '',
          PROJECTS_TABLE: props.tables[TABLE_NAMES.PROJECTS]?.tableName ?? '',
        },
        logRetention,
      });

      return fn;
    };

    const apiHandler = createFunction('ApiHandler', LAMBDA_NAMES.API_HANDLER);

    const authRole = createLambdaExecutionRole(this, 'AuthHandlerRole', {
      roleName: `${LAMBDA_NAMES.AUTH_HANDLER}-${config.envName}`,
      tableArns,
      bucketArns: [],
      userPoolArn: props.userPool.userPoolArn,
      includeCognitoAdmin: true,
      includeCognitoAuth: true,
    });

    const repoRoot = path.join(__dirname, '../../..');
    const authBundlePath = path.join(repoRoot, 'backend/auth/dist-bundle');

    const authHandler = new lambda.Function(this, 'AuthHandler', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset(authBundlePath),
      functionName: `${LAMBDA_NAMES.AUTH_HANDLER}-${config.envName}`,
      description: 'Authentication API – Cognito + DynamoDB user profiles',
      role: authRole,
      memorySize: config.lambdaMemorySize,
      timeout: cdk.Duration.seconds(config.lambdaTimeoutSeconds),
      tracing: lambda.Tracing.ACTIVE,
      environment: {
        ENV_NAME: config.envName,
        COGNITO_CLIENT_ID: props.userPoolClientId,
        COGNITO_USER_POOL_ID: props.userPool.userPoolId,
        USERS_TABLE: props.tables[TABLE_NAMES.USERS]?.tableName ?? '',
        AWS_NODEJS_CONNECTION_REUSE_ENABLED: '1',
      },
      logRetention,
    });
    const projectHandler = createFunction('ProjectHandler', LAMBDA_NAMES.PROJECT_HANDLER);
    const conversationHandler = createFunction('ConversationHandler', LAMBDA_NAMES.CONVERSATION_HANDLER);
    const deploymentHandler = createFunction('DeploymentHandler', LAMBDA_NAMES.DEPLOYMENT_HANDLER);
    const domainHandler = createFunction('DomainHandler', LAMBDA_NAMES.DOMAIN_HANDLER);
    const siteGenerator = createFunction('SiteGenerator', LAMBDA_NAMES.SITE_GENERATOR);
    const webhookHandler = createFunction('WebhookHandler', LAMBDA_NAMES.WEBHOOK_HANDLER);

    this.functions = {
      [LAMBDA_NAMES.API_HANDLER]: apiHandler,
      [LAMBDA_NAMES.AUTH_HANDLER]: authHandler,
      [LAMBDA_NAMES.PROJECT_HANDLER]: projectHandler,
      [LAMBDA_NAMES.CONVERSATION_HANDLER]: conversationHandler,
      [LAMBDA_NAMES.DEPLOYMENT_HANDLER]: deploymentHandler,
      [LAMBDA_NAMES.DOMAIN_HANDLER]: domainHandler,
      [LAMBDA_NAMES.SITE_GENERATOR]: siteGenerator,
      [LAMBDA_NAMES.WEBHOOK_HANDLER]: webhookHandler,
    };

    // Step Functions: site generation workflow skeleton
    const validateTask = new tasks.LambdaInvoke(this, 'ValidateProject', {
      lambdaFunction: projectHandler,
      outputPath: '$.Payload',
    });

    const generateTask = new tasks.LambdaInvoke(this, 'GenerateSite', {
      lambdaFunction: siteGenerator,
      outputPath: '$.Payload',
    });

    const deployTask = new tasks.LambdaInvoke(this, 'DeploySite', {
      lambdaFunction: deploymentHandler,
      outputPath: '$.Payload',
    });

    const definition = validateTask.next(generateTask).next(deployTask);

    this.siteGenerationStateMachine = new sfn.StateMachine(this, 'SiteGenerationStateMachine', {
      stateMachineName: `${SITE_GENERATION_STATE_MACHINE}-${config.envName}`,
      definitionBody: sfn.DefinitionBody.fromChainable(definition),
      tracingEnabled: true,
    });

    // Site generation is started by EventBridge (below), not by siteGenerator Lambda.
    // Do not grant siteGenerator states:StartExecution here — it creates a CFN circular
    // dependency (SM invokes siteGenerator, siteGenerator policy would reference SM).

    // EventBridge rules
    new events.Rule(this, 'ProjectCreatedRule', {
      eventBus: this.eventBus,
      eventPattern: {
        source: [EVENT_SOURCE],
        detailType: ['ProjectCreated'],
      },
      targets: [new targets.LambdaFunction(projectHandler)],
    });

    new events.Rule(this, 'SiteGenerationRequestedRule', {
      eventBus: this.eventBus,
      eventPattern: {
        source: [EVENT_SOURCE],
        detailType: ['SiteGenerationRequested'],
      },
      targets: [new targets.SfnStateMachine(this.siteGenerationStateMachine)],
    });

    // DynamoDB stream trigger on Projects (audit / async processing)
    const projectsTable = props.tables[TABLE_NAMES.PROJECTS];
    if (projectsTable?.tableStreamArn) {
      projectHandler.addEventSource(
        new lambdaEventSources.DynamoEventSource(projectsTable as dynamodb.Table, {
          startingPosition: lambda.StartingPosition.LATEST,
          batchSize: 10,
          retryAttempts: 2,
        }),
      );
    }

    Object.entries(this.functions).forEach(([name, fn]) => {
      exportToSsm(this, config, `lambda/${name}/arn`, fn.functionArn);
      exportToSsm(this, config, `lambda/${name}/name`, fn.functionName);
    });

    exportToSsm(this, config, 'events/busArn', this.eventBus.eventBusArn);
    exportToSsm(this, config, 'events/busName', this.eventBus.eventBusName);
    exportToSsm(this, config, 'sfn/siteGenerationArn', this.siteGenerationStateMachine.stateMachineArn);

    new cdk.CfnOutput(this, 'EventBusName', { value: this.eventBus.eventBusName });
    new cdk.CfnOutput(this, 'SiteGenerationStateMachineArn', {
      value: this.siteGenerationStateMachine.stateMachineArn,
    });

    Object.entries(config.tags).forEach(([key, value]) => {
      cdk.Tags.of(this).add(key, value);
    });
  }
}

export function createLambdaStack(app: cdk.App, props: LambdaStackProps): LambdaStack {
  return new LambdaStack(app, stackName('lambda', props.config), props);
}
