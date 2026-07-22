/**
 * A time-limited, revocable grant of access to a slice of a user's Solid pod.
 *
 * Backed by a WAC ACL on the pod resource plus a mirrored Redis TTL entry
 * (see `pod-service/src/solid/acl-manager.ts`) — the two must always agree;
 * the Redis entry is the source of truth for expiry-driven revocation since
 * CSS does not natively support time-limited ACLs.
 */
export interface ConsentGrant {
  /** tokenId — used for revocation and as the RFQ's `consentToken`. */
  id: string
  userId: string
  podUrl: string
  /** WebID of the grantee (insurer agent or the exchange service itself). */
  grantedTo: string
  /** Pod paths, e.g. ['insurance/vehicle', 'insurance/drivers']. */
  grantedFields: string[]
  modes: ('Read' | 'Write' | 'Append')[]
  grantedAt: string
  validUntil: string
  revoked: boolean
  revokedAt?: string
  /** Human-readable purpose shown to the user, e.g. 'Motor insurance quote — DataVault Exchange'. */
  purpose: string
}

/**
 * An immutable entry in a user's `/consent-log/` — the append-only audit
 * trail of every grant, access, revoke, and expiry event on their pod.
 */
export interface ConsentEvent {
  id: string
  type: 'grant' | 'access' | 'revoke' | 'expiry'
  tokenId: string
  /** Who triggered the event — a WebID, service name, or 'system' for expiry. */
  actor: string
  fields: string[]
  timestamp: string
  metadata?: Record<string, unknown>
}
