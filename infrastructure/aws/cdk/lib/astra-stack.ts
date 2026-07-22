import { NestedStack, type NestedStackProps, Duration } from 'aws-cdk-lib'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import * as ecs from 'aws-cdk-lib/aws-ecs'
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2'
import type { Construct } from 'constructs'

export interface AstraStackProps extends NestedStackProps {
  vpc: ec2.Vpc
  cluster: ecs.Cluster
  redisEndpoint: string
  exchangeCallbackUrl: string
  bidCallbackUrl: string
}

export class AstraStack extends NestedStack {
  public readonly service: ecs.FargateService
  public readonly internalUrl: string

  constructor(scope: Construct, id: string, props: AstraStackProps) {
    super(scope, id, props)

    // ASTRA runs as a single JVM process hosting all agents. Fargate gives
    // us a persistent, long-lived container (unlike Lambda, which is
    // stateless and would lose every agent's belief base between
    // invocations). The belief base itself is in-memory; Redis
    // (AuctionModule's persist()) provides durability across restarts.
    // Horizontal scaling requires ASTRA cluster/multi-node support, which
    // does not exist yet — this stack runs a single task and scales
    // vertically (task CPU/memory) until that changes.
    const taskDefinition = new ecs.FargateTaskDefinition(this, 'AstraTaskDef', {
      cpu: 1024,
      memoryLimitMiB: 2048,
    })

    taskDefinition.addContainer('astra-auction', {
      image: ecs.ContainerImage.fromAsset('../../packages/astra-auction'),
      environment: {
        AUCTION_PORT: '8080',
        REDIS_URL: props.redisEndpoint,
        EXCHANGE_CALLBACK_URL: props.exchangeCallbackUrl,
        BID_CALLBACK_URL: props.bidCallbackUrl,
        LOG_LEVEL: 'INFO',
      },
      portMappings: [{ containerPort: 8080 }],
      logging: ecs.LogDrivers.awsLogs({ streamPrefix: 'astra-auction' }),
    })

    this.service = new ecs.FargateService(this, 'AstraService', {
      cluster: props.cluster,
      taskDefinition,
      desiredCount: 1, // single instance — see class docstring above on why
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
    })

    // Internal ALB only — the ASTRA REST surface is a black box consumed
    // exclusively by exchange-service inside the VPC, never exposed
    // publicly (see docs/architecture.md).
    const lb = new elbv2.ApplicationLoadBalancer(this, 'AstraInternalLB', {
      vpc: props.vpc,
      internetFacing: false,
    })
    const listener = lb.addListener('AstraListener', { port: 8080, open: false })
    listener.addTargets('AstraTargets', {
      port: 8080,
      targets: [this.service],
      healthCheck: { path: '/auctioneer/state', interval: Duration.seconds(30) },
    })

    this.internalUrl = `http://${lb.loadBalancerDnsName}:8080`
  }
}
