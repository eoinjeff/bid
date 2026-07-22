import { NestedStack, type NestedStackProps } from 'aws-cdk-lib'
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2'
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront'
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins'
import type { Construct } from 'constructs'

export interface GatewayStackProps extends NestedStackProps {
  apiGatewayInternalUrl: string
}

export class DataVaultGatewayStack extends NestedStack {
  public readonly httpApi: apigwv2.HttpApi
  public readonly distributionDomainName: string

  constructor(scope: Construct, id: string, props: GatewayStackProps) {
    super(scope, id, props)

    // API Gateway HTTP API — a thin pass-through in front of the
    // api-gateway ECS service (running behind an internal ALB in
    // exchange-stack/gateway-stack's sibling stacks). Kept separate from
    // that service rather than replacing it: api-gateway already owns
    // auth/rate-limiting/proxying logic (see packages/api-gateway), so
    // this layer only adds the AWS-managed edge (custom domain, WAF
    // attachment point, CloudFront integration) in front of it.
    this.httpApi = new apigwv2.HttpApi(this, 'DataVaultHttpApi', {
      apiName: 'datavault-api',
      description: 'Edge entrypoint in front of the api-gateway ECS service',
      defaultIntegration: new integrations.HttpUrlIntegration('ApiGatewayIntegration', props.apiGatewayInternalUrl),
    })

    // ACM certificate placeholder — a real deployment needs a validated
    // certificate for the chosen custom domain before this is usable with
    // HTTPS on a non-*.execute-api.*.amazonaws.com hostname.
    // const certificate = acm.Certificate.fromCertificateArn(this, 'Cert', 'arn:aws:acm:...')

    const apiDomain = `${this.httpApi.httpApiId}.execute-api.${this.region}.amazonaws.com`
    const distribution = new cloudfront.Distribution(this, 'DataVaultCdn', {
      defaultBehavior: {
        origin: new origins.HttpOrigin(apiDomain),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
        cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED, // this is an API, not static content
      },
    })

    this.distributionDomainName = distribution.distributionDomainName
  }
}
