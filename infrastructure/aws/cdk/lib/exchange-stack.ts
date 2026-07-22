import { NestedStack, type NestedStackProps, Duration, SecretValue } from 'aws-cdk-lib'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import * as ecs from 'aws-cdk-lib/aws-ecs'
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2'
import * as rds from 'aws-cdk-lib/aws-rds'
import * as elasticache from 'aws-cdk-lib/aws-elasticache'
import type { Construct } from 'constructs'

export interface ExchangeStackProps extends NestedStackProps {
  vpc: ec2.Vpc
  cluster: ecs.Cluster
  astraAuctionUrl: string
  podServiceUrl: string
  internalJwtSecret: string
}

export class ExchangeStack extends NestedStack {
  public readonly service: ecs.FargateService
  public readonly internalUrl: string
  public readonly redisEndpoint: string

  constructor(scope: Construct, id: string, props: ExchangeStackProps) {
    super(scope, id, props)

    // RDS PostgreSQL — exchange-service's own durable store for insurer
    // registrations, bid strategies, and auction/bid history (see
    // packages/exchange-service/src/db.py). Single-AZ at this scale; add
    // Multi-AZ once this becomes a production dependency rather than a
    // prototype.
    const dbSubnetGroup = new rds.SubnetGroup(this, 'ExchangeDbSubnets', {
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      description: 'Subnets for the exchange-service RDS instance',
    })

    const database = new rds.DatabaseInstance(this, 'ExchangeDatabase', {
      engine: rds.DatabaseInstanceEngine.postgres({ version: rds.PostgresEngineVersion.VER_16 }),
      vpc: props.vpc,
      subnetGroup: dbSubnetGroup,
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      credentials: rds.Credentials.fromPassword('datavault', SecretValue.unsafePlainText('changeme-use-secrets-manager')),
      databaseName: 'datavault',
      allocatedStorage: 20,
      removalPolicy: undefined, // default RETAIN in prod-like environments
    })

    // ElastiCache Redis — shared with pod-service (consent TTLs) and
    // astra-auction (agent state durability); this cluster is the single
    // source of truth across all three.
    const redisSubnetGroup = new elasticache.CfnSubnetGroup(this, 'ExchangeRedisSubnets', {
      description: 'Subnets for the shared ElastiCache Redis cluster',
      subnetIds: props.vpc.selectSubnets({ subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS }).subnetIds,
    })
    const redisCluster = new elasticache.CfnCacheCluster(this, 'ExchangeRedis', {
      engine: 'redis',
      cacheNodeType: 'cache.t4g.micro',
      numCacheNodes: 1,
      cacheSubnetGroupName: redisSubnetGroup.ref,
    })
    this.redisEndpoint = `redis://${redisCluster.attrRedisEndpointAddress}:${redisCluster.attrRedisEndpointPort}`

    const taskDefinition = new ecs.FargateTaskDefinition(this, 'ExchangeTaskDef', {
      cpu: 512,
      memoryLimitMiB: 1024,
    })

    taskDefinition.addContainer('exchange-service', {
      image: ecs.ContainerImage.fromAsset('../../packages/exchange-service'),
      environment: {
        POD_SERVICE_URL: props.podServiceUrl,
        ASTRA_AUCTION_URL: props.astraAuctionUrl,
        REDIS_URL: this.redisEndpoint,
        DATABASE_URL: `postgresql://datavault:changeme-use-secrets-manager@${database.instanceEndpoint.hostname}:5432/datavault`,
        INTERNAL_JWT_SECRET: props.internalJwtSecret,
      },
      portMappings: [{ containerPort: 8000 }],
      logging: ecs.LogDrivers.awsLogs({ streamPrefix: 'exchange-service' }),
    })

    this.service = new ecs.FargateService(this, 'ExchangeService', {
      cluster: props.cluster,
      taskDefinition,
      desiredCount: 2,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
    })
    database.connections.allowDefaultPortFrom(this.service)

    const lb = new elbv2.ApplicationLoadBalancer(this, 'ExchangeInternalLB', {
      vpc: props.vpc,
      internetFacing: false,
    })
    const listener = lb.addListener('ExchangeListener', { port: 8000, open: false })
    listener.addTargets('ExchangeTargets', {
      port: 8000,
      targets: [this.service],
      healthCheck: { path: '/health', interval: Duration.seconds(30) },
    })

    this.internalUrl = `http://${lb.loadBalancerDnsName}:8000`
  }
}
