import { useCallback, useEffect, useState } from 'react'
import type { ConsentEvent, ConsentGrant } from '@datavault/shared'
import { getActiveGrants, getConsentLog, revokeConsent } from '../lib/pod-client.js'
import { useWebOIDC } from './useWebOIDC.js'

export function useConsent() {
  const { session } = useWebOIDC()
  const [grants, setGrants] = useState<ConsentGrant[]>([])
  const [log, setLog] = useState<ConsentEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!session) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [activeGrants, auditLog] = await Promise.all([
        getActiveGrants(session.userId),
        getConsentLog(session.userId, { limit: 50 }),
      ])
      setGrants(activeGrants)
      setLog(auditLog.events)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load consent data')
    } finally {
      setLoading(false)
    }
  }, [session])

  useEffect(() => {
    refresh()
  }, [refresh])

  const revoke = useCallback(
    async (tokenId: string) => {
      await revokeConsent(tokenId)
      await refresh()
    },
    [refresh],
  )

  return { grants, log, loading, error, refresh, revoke }
}
