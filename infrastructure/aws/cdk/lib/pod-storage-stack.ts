import { Duration, NestedStack, type NestedStackProps, RemovalPolicy } from 'aws-cdk-lib'
import * as s3 from 'aws-cdk-lib/aws-s3'
import type { Construct } from 'constructs'

export class PodStorageStack extends NestedStack {
  public readonly podBucket: s3.Bucket

  constructor(scope: Construct, id: string, props?: NestedStackProps) {
    super(scope, id, props)

    // Prefix-per-user chosen over bucket-per-user to avoid the S3 bucket
    // limit (100k default per account). Trade-off: slightly weaker
    // isolation than a dedicated bucket per user, mitigated by IAM
    // prefix-level policies scoping each user's pod-service session to
    // `users/${userId}/*` only — see pod-service's production S3 adapter
    // (not implemented at TRL 5; local dev uses Community Solid Server's
    // file-based storage instead, see docker-compose.yml).
    this.podBucket = new s3.Bucket(this, 'PodStorageBucket', {
      bucketName: undefined, // let CloudFormation generate a unique name
      versioned: true, // pod resources can be overwritten; versioning gives us undo + audit trail
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      lifecycleRules: [
        {
          // Old versions of pod resources: keep 30 days of history, then
          // expire — balances the audit/undo value above against storage
          // cost at scale.
          noncurrentVersionExpiration: Duration.days(30),
        },
      ],
      removalPolicy: RemovalPolicy.RETAIN, // never auto-delete user data on stack teardown
    })
  }
}
