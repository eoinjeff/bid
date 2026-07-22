import { Stack, type StackProps, CfnOutput } from 'aws-cdk-lib'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import * as ecs from 'aws-cdk-lib/aws-ecs'
import type { Construct } from 'constructs'
import { PodStorageStack } from './pod-storage-stack.js'
import { AstraStack } from './astra-stack.js'
import { ExchangeStack } from './exchange-stack.js'
import { DataVaultGatewayStack } from './gateway-stack.js'

export interface DataVaultStackProps extends StackProps {
  /** Must match pod-service's JWT_SECRET (see docker-compose.yml / .env.example). */
  internalJwtSecret: string
}

/**
 * Root stack — provisions the shared VPC and ECS cluster, then wires up
 * the nested stacks in dependency order: storage first, then the two
 * backend services (astra-auction, exchange-service, which needs
 * astra-auction's URL), then the public gateway edge.
 *
 * pod-service and api-gateway themselves are not yet modelled here as CDK
 * constructs (they run against Community Solid Server locally via
 * docker-compose.yml) — TODO once a production CSS deployment target is
 * chosen; astra-stack and exchange-stack are the two services worth
 * modelling first since they have real infrastructure dependencies (RDS,
 * ElastiCache) that don't exist in local dev.
 */
export class DataVaultStack extends Stack {
  constructor(scope: Construct, id: string, props: DataVaultStackProps) {
    super(scope, id, props)

    const vpc = new ec2.Vpc(this, 'DataVaultVpc', {
      maxAzs: 2,
      natGateways: 1, // single NAT for cost at this scale; add one per AZ for production HA
    })

    const cluster = new ecs.Cluster(this, 'DataVaultCluster', { vpc })

    new PodStorageStack(this, 'PodStorage')

    const astra = new AstraStack(this, 'Astra', {
      vpc,
      cluster,
      // Exchange-stack's URL isn't known yet at this point in synthesis —
      // astra-auction's outbound webhook calls need exchange-service's
      // internal ALB DNS name, but exchange-stack is created below and
      // needs astra's URL as an input. Broken by pointing both at a
      // well-known internal DNS pattern (ECS Service Discovery /
      // Cloud Map) rather than each other's CDK-generated ALB DNS name.
      // TODO: wire up AWS Cloud Map service discovery so these resolve to
      // stable names (e.g. astra-auction.datavault.internal) instead.
      redisEndpoint: 'redis://exchange-redis.datavault.internal:6379',
      exchangeCallbackUrl: 'http://exchange-service.datavault.internal:8000/api/webhooks/auction-complete',
      bidCallbackUrl: 'http://exchange-service.datavault.internal:8000/api/webhooks/bid-received',
    })

    const exchange = new ExchangeStack(this, 'Exchange', {
      vpc,
      cluster,
      astraAuctionUrl: astra.internalUrl,
      podServiceUrl: 'http://pod-service.datavault.internal:3001', // TODO: model pod-service as a CDK construct
      internalJwtSecret: props.internalJwtSecret,
    })

    const gateway = new DataVaultGatewayStack(this, 'Gateway', {
      apiGatewayInternalUrl: 'http://api-gateway.datavault.internal:4000', // TODO: model api-gateway as a CDK construct
    })

    new CfnOutput(this, 'AstraInternalUrl', { value: astra.internalUrl })
    new CfnOutput(this, 'ExchangeInternalUrl', { value: exchange.internalUrl })
    new CfnOutput(this, 'CdnDomainName', { value: gateway.distributionDomainName })
  }
}
