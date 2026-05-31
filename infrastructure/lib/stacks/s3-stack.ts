import * as cdk from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { APP_NAME } from '../config/constants';
import { exportToSsm } from '../constructs/ssm-export';
import { stackName } from '../config/environments';
import { BaseStackProps, S3StackOutputs } from '../types/stack-props';

export class S3Stack extends cdk.Stack implements S3StackOutputs {
  public readonly assetsBucket: s3.Bucket;
  public readonly generatedSitesBucket: s3.Bucket;
  public readonly deploymentsBucket: s3.Bucket;
  public readonly auditLogsBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: BaseStackProps) {
    super(scope, id, props);
    const { config } = props;

    cdk.Tags.of(this).add('Stack', 'S3');

    const bucketDefaults: Partial<s3.BucketProps> = {
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: config.envName !== 'dev',
      removalPolicy: config.removalPolicy,
      autoDeleteObjects: config.envName === 'dev',
    };

    this.assetsBucket = new s3.Bucket(this, 'AssetsBucket', {
      ...bucketDefaults,
      bucketName: `${APP_NAME.toLowerCase()}-${config.envName}-assets-${this.account}`,
      cors: [
        {
          allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.PUT, s3.HttpMethods.HEAD],
          allowedOrigins: config.cognitoCallbackUrls.map((u) => new URL(u).origin),
          allowedHeaders: ['*'],
          maxAge: 3600,
        },
      ],
      lifecycleRules: [
        {
          id: 'AbortIncompleteMultipart',
          abortIncompleteMultipartUploadAfter: cdk.Duration.days(7),
        },
      ],
    });

    this.generatedSitesBucket = new s3.Bucket(this, 'GeneratedSitesBucket', {
      ...bucketDefaults,
      bucketName: `${APP_NAME.toLowerCase()}-${config.envName}-generated-sites-${this.account}`,
      lifecycleRules: [
        {
          id: 'TransitionOldVersions',
          noncurrentVersionTransitions: [
            {
              storageClass: s3.StorageClass.INFREQUENT_ACCESS,
              transitionAfter: cdk.Duration.days(90),
            },
          ],
        },
      ],
    });

    this.deploymentsBucket = new s3.Bucket(this, 'DeploymentsBucket', {
      ...bucketDefaults,
      bucketName: `${APP_NAME.toLowerCase()}-${config.envName}-deployments-${this.account}`,
    });

    this.auditLogsBucket = new s3.Bucket(this, 'AuditLogsBucket', {
      ...bucketDefaults,
      bucketName: `${APP_NAME.toLowerCase()}-${config.envName}-audit-logs-${this.account}`,
      objectLockEnabled: config.envName === 'prod',
      lifecycleRules: [
        {
          id: 'RetainAuditLogs',
          expiration: config.envName === 'dev' ? cdk.Duration.days(90) : undefined,
          transitions: config.envName !== 'dev'
            ? [{ storageClass: s3.StorageClass.GLACIER, transitionAfter: cdk.Duration.days(365) }]
            : undefined,
        },
      ],
    });

    // Deny non-TLS access (defense in depth with enforceSSL)
    [this.assetsBucket, this.generatedSitesBucket, this.deploymentsBucket, this.auditLogsBucket].forEach(
      (bucket, i) => {
        bucket.addToResourcePolicy(
          new iam.PolicyStatement({
            sid: `DenyInsecureTransport${i}`,
            effect: iam.Effect.DENY,
            principals: [new iam.AnyPrincipal()],
            actions: ['s3:*'],
            resources: [bucket.bucketArn, `${bucket.bucketArn}/*`],
            conditions: { Bool: { 'aws:SecureTransport': 'false' } },
          }),
        );
      },
    );

    const buckets = {
      assets: this.assetsBucket,
      generatedSites: this.generatedSitesBucket,
      deployments: this.deploymentsBucket,
      auditLogs: this.auditLogsBucket,
    };

    Object.entries(buckets).forEach(([name, bucket]) => {
      exportToSsm(this, config, `s3/${name}/arn`, bucket.bucketArn);
      exportToSsm(this, config, `s3/${name}/name`, bucket.bucketName);
    });

    new cdk.CfnOutput(this, 'AssetsBucketName', { value: this.assetsBucket.bucketName });
    new cdk.CfnOutput(this, 'GeneratedSitesBucketName', { value: this.generatedSitesBucket.bucketName });

    Object.entries(config.tags).forEach(([key, value]) => {
      cdk.Tags.of(this).add(key, value);
    });
  }
}

export function createS3Stack(app: cdk.App, props: BaseStackProps): S3Stack {
  return new S3Stack(app, stackName('s3', props.config), props);
}
