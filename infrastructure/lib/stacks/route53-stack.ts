import * as cdk from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import { Construct } from 'constructs';
import { APP_NAME_KEBAB } from '../config/constants';
import { exportToSsm } from '../constructs/ssm-export';
import { stackName } from '../config/environments';
import { BaseStackProps, Route53StackOutputs } from '../types/stack-props';

export interface Route53StackProps extends BaseStackProps {
  readonly restApi: apigateway.IRestApi;
}

export class Route53Stack extends cdk.Stack implements Route53StackOutputs {
  public readonly hostedZone?: route53.IHostedZone;
  public readonly apiDomainName?: string;

  constructor(scope: Construct, id: string, props: Route53StackProps) {
    super(scope, id, props);
    const { config } = props;

    cdk.Tags.of(this).add('Stack', 'Route53');

    if (!config.domainName) {
      new cdk.CfnOutput(this, 'Route53Skipped', {
        value: 'No domainName configured – set WB_DOMAIN_NAME for custom domains',
      });
      Object.entries(config.tags).forEach(([key, value]) => {
        cdk.Tags.of(this).add(key, value);
      });
      return;
    }

    if (config.hostedZoneId) {
      this.hostedZone = route53.HostedZone.fromHostedZoneAttributes(this, 'HostedZone', {
        hostedZoneId: config.hostedZoneId,
        zoneName: config.domainName,
      });
    } else {
      this.hostedZone = new route53.HostedZone(this, 'HostedZone', {
        zoneName: config.domainName,
        comment: `${APP_NAME_KEBAB} ${config.envName} hosted zone`,
      });
      exportToSsm(this, config, 'route53/hostedZoneId', this.hostedZone.hostedZoneId);
      exportToSsm(this, config, 'route53/hostedZoneName', this.hostedZone.zoneName);
    }

    const apiFqdn = `${config.apiSubdomain}.${config.domainName}`;
    this.apiDomainName = apiFqdn;

    const certificate = new acm.Certificate(this, 'ApiCertificate', {
      domainName: apiFqdn,
      validation: acm.CertificateValidation.fromDns(this.hostedZone),
    });

    const customDomain = new apigateway.DomainName(this, 'ApiCustomDomain', {
      domainName: apiFqdn,
      certificate,
      endpointType: apigateway.EndpointType.REGIONAL,
      securityPolicy: apigateway.SecurityPolicy.TLS_1_2,
    });

    new apigateway.BasePathMapping(this, 'ApiBasePathMapping', {
      domainName: customDomain,
      restApi: props.restApi,
      stage: props.restApi.deploymentStage,
    });

    new route53.ARecord(this, 'ApiAliasRecord', {
      zone: this.hostedZone,
      recordName: config.apiSubdomain,
      target: route53.RecordTarget.fromAlias(
        new targets.ApiGatewayDomain(customDomain),
      ),
    });

    exportToSsm(this, config, 'route53/apiDomain', apiFqdn);
    exportToSsm(this, config, 'route53/apiCertificateArn', certificate.certificateArn);

    new cdk.CfnOutput(this, 'ApiCustomDomain', { value: `https://${apiFqdn}` });
    new cdk.CfnOutput(this, 'HostedZoneId', { value: this.hostedZone.hostedZoneId });

    Object.entries(config.tags).forEach(([key, value]) => {
      cdk.Tags.of(this).add(key, value);
    });
  }
}

export function createRoute53Stack(app: cdk.App, props: Route53StackProps): Route53Stack {
  return new Route53Stack(app, stackName('route53', props.config), props);
}
