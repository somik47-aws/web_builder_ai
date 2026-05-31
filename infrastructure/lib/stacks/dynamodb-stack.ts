import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';
import { ApplicationTable } from '../constructs/dynamodb-table';
import { exportToSsm } from '../constructs/ssm-export';
import { TABLE_NAMES } from '../config/constants';
import { stackName } from '../config/environments';
import { BaseStackProps, DynamoDbStackOutputs } from '../types/stack-props';

export class DynamoDbStack extends cdk.Stack implements DynamoDbStackOutputs {
  public readonly tables: Record<string, dynamodb.ITable>;

  constructor(scope: Construct, id: string, props: BaseStackProps) {
    super(scope, id, props);
    const { config } = props;

    cdk.Tags.of(this).add('Stack', 'DynamoDB');

    const users = new ApplicationTable(this, 'UsersTable', {
      tableName: TABLE_NAMES.USERS,
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      globalSecondaryIndexes: [
        {
          indexName: 'EmailIndex',
          partitionKey: { name: 'email', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
        },
      ],
      config,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
    });

    const projects = new ApplicationTable(this, 'ProjectsTable', {
      tableName: TABLE_NAMES.PROJECTS,
      partitionKey: { name: 'projectId', type: dynamodb.AttributeType.STRING },
      globalSecondaryIndexes: [
        {
          indexName: 'UserIdIndex',
          partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'updatedAt', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
        },
      ],
      config,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
    });

    const conversations = new ApplicationTable(this, 'ConversationsTable', {
      tableName: TABLE_NAMES.CONVERSATIONS,
      partitionKey: { name: 'conversationId', type: dynamodb.AttributeType.STRING },
      globalSecondaryIndexes: [
        {
          indexName: 'ProjectIdIndex',
          partitionKey: { name: 'projectId', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'createdAt', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
        },
      ],
      config,
    });

    const domains = new ApplicationTable(this, 'DomainsTable', {
      tableName: TABLE_NAMES.DOMAINS,
      partitionKey: { name: 'domainId', type: dynamodb.AttributeType.STRING },
      globalSecondaryIndexes: [
        {
          indexName: 'ProjectIdIndex',
          partitionKey: { name: 'projectId', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
        },
        {
          indexName: 'DomainNameIndex',
          partitionKey: { name: 'domainName', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
        },
      ],
      config,
    });

    const deployments = new ApplicationTable(this, 'DeploymentsTable', {
      tableName: TABLE_NAMES.DEPLOYMENTS,
      partitionKey: { name: 'deploymentId', type: dynamodb.AttributeType.STRING },
      globalSecondaryIndexes: [
        {
          indexName: 'ProjectIdIndex',
          partitionKey: { name: 'projectId', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'deployedAt', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
        },
      ],
      config,
    });

    const generatedSites = new ApplicationTable(this, 'GeneratedSitesTable', {
      tableName: TABLE_NAMES.GENERATED_SITES,
      partitionKey: { name: 'siteId', type: dynamodb.AttributeType.STRING },
      globalSecondaryIndexes: [
        {
          indexName: 'ProjectIdIndex',
          partitionKey: { name: 'projectId', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'version', type: dynamodb.AttributeType.NUMBER },
          projectionType: dynamodb.ProjectionType.ALL,
        },
      ],
      config,
    });

    const subscriptions = new ApplicationTable(this, 'SubscriptionsTable', {
      tableName: TABLE_NAMES.SUBSCRIPTIONS,
      partitionKey: { name: 'subscriptionId', type: dynamodb.AttributeType.STRING },
      globalSecondaryIndexes: [
        {
          indexName: 'UserIdIndex',
          partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
        },
        {
          indexName: 'StripeCustomerIdIndex',
          partitionKey: { name: 'stripeCustomerId', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
        },
      ],
      config,
    });

    const templates = new ApplicationTable(this, 'TemplatesTable', {
      tableName: TABLE_NAMES.TEMPLATES,
      partitionKey: { name: 'templateId', type: dynamodb.AttributeType.STRING },
      globalSecondaryIndexes: [
        {
          indexName: 'CategoryIndex',
          partitionKey: { name: 'category', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'name', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
        },
      ],
      config,
    });

    const auditLogs = new ApplicationTable(this, 'AuditLogsTable', {
      tableName: TABLE_NAMES.AUDIT_LOGS,
      partitionKey: { name: 'logId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'timestamp', type: dynamodb.AttributeType.STRING },
      globalSecondaryIndexes: [
        {
          indexName: 'UserIdIndex',
          partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'timestamp', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
        },
        {
          indexName: 'ResourceIndex',
          partitionKey: { name: 'resourceType', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'resourceId', type: dynamodb.AttributeType.STRING },
          projectionType: dynamodb.ProjectionType.ALL,
        },
      ],
      config,
      stream: dynamodb.StreamViewType.NEW_IMAGE,
    });

    this.tables = {
      [TABLE_NAMES.USERS]: users.table,
      [TABLE_NAMES.PROJECTS]: projects.table,
      [TABLE_NAMES.CONVERSATIONS]: conversations.table,
      [TABLE_NAMES.DOMAINS]: domains.table,
      [TABLE_NAMES.DEPLOYMENTS]: deployments.table,
      [TABLE_NAMES.GENERATED_SITES]: generatedSites.table,
      [TABLE_NAMES.SUBSCRIPTIONS]: subscriptions.table,
      [TABLE_NAMES.TEMPLATES]: templates.table,
      [TABLE_NAMES.AUDIT_LOGS]: auditLogs.table,
    };

    Object.entries(this.tables).forEach(([name, table]) => {
      exportToSsm(this, config, `dynamodb/${name}/arn`, table.tableArn);
      exportToSsm(this, config, `dynamodb/${name}/name`, table.tableName);
    });

    new cdk.CfnOutput(this, 'UsersTableName', { value: users.table.tableName });
    new cdk.CfnOutput(this, 'ProjectsTableName', { value: projects.table.tableName });

    Object.entries(config.tags).forEach(([key, value]) => {
      cdk.Tags.of(this).add(key, value);
    });
  }
}

export function createDynamoDbStack(
  app: cdk.App,
  props: BaseStackProps,
): DynamoDbStack {
  return new DynamoDbStack(app, stackName('dynamodb', props.config), props);
}
