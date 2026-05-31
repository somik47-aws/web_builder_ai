import * as ssm from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';
import { SSM_PREFIX } from '../config/constants';
import { EnvironmentConfig } from '../config/environments';

/** Export a stack output to SSM Parameter Store for cross-stack discovery */
export function exportToSsm(
  scope: Construct,
  config: EnvironmentConfig,
  name: string,
  value: string,
  description?: string,
): ssm.StringParameter {
  const parameterName = `${SSM_PREFIX}/${config.envName}/${name}`;
  const safeId = name.replace(/[^a-zA-Z0-9]/g, '');
  return new ssm.StringParameter(scope, `Ssm${safeId}`, {
    parameterName,
    stringValue: value,
    description: description ?? `${name} for ${config.envName}`,
    tier: ssm.ParameterTier.STANDARD,
  });
}
