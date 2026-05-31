import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';
import { APP_NAME } from '../config/constants';
import { EnvironmentConfig } from '../config/environments';

export interface ApplicationTableProps {
  readonly tableName: string;
  readonly partitionKey: dynamodb.Attribute;
  readonly sortKey?: dynamodb.Attribute;
  readonly globalSecondaryIndexes?: dynamodb.GlobalSecondaryIndexProps[];
  readonly config: EnvironmentConfig;
  readonly stream?: dynamodb.StreamViewType;
}

/**
 * Opinionated DynamoDB table for the SaaS data model.
 * PAY_PER_REQUEST billing, AWS-managed encryption, PITR per environment.
 */
export class ApplicationTable extends Construct {
  public readonly table: dynamodb.Table;

  constructor(scope: Construct, id: string, props: ApplicationTableProps) {
    super(scope, id);

    const physicalName = `${APP_NAME}-${props.config.envName}-${props.tableName}`;

    this.table = new dynamodb.Table(this, 'Table', {
      tableName: physicalName,
      partitionKey: props.partitionKey,
      sortKey: props.sortKey,
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      pointInTimeRecovery: props.config.pointInTimeRecovery,
      removalPolicy: props.config.removalPolicy,
      stream: props.stream,
      deletionProtection: props.config.deletionProtection,
    });

    props.globalSecondaryIndexes?.forEach((gsi, index) => {
      this.table.addGlobalSecondaryIndex({
        ...gsi,
        indexName: gsi.indexName ?? `GSI${index + 1}`,
      });
    });
  }
}
