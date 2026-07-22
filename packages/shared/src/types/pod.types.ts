/** Metadata describing a provisioned Solid pod for a DataVault user. */
export interface PodConfig {
  userId: string
  /** e.g. https://pods.datavault.ie/users/abc123/ */
  podUrl: string
  /** e.g. https://pods.datavault.ie/users/abc123/identity/profile#me */
  webId: string
  storageQuotaMB: number
  createdAt: string
  tier: 'free' | 'premium'
}

/** A single write to a pod resource, as accepted by `PUT /api/pods/:userId/data/*`. */
export interface PodDataWriteRequest {
  /** Relative to pod root, e.g. 'insurance/vehicle'. */
  path: string
  data: Record<string, unknown>
  contentType: 'application/ld+json' | 'text/turtle'
}
