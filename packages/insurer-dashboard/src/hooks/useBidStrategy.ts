import { useCallback, useEffect, useState } from 'react'
import type { BidRules } from '@datavault/shared'
import { apiRequest } from '../lib/api'

export function useBidStrategy(insurerId: string) {
  const [rules, setRules] = useState<BidRules | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiRequest<BidRules>(`/api/insurers/${insurerId}/strategy`)
      setRules(data)
    } catch {
      setRules(null) // no strategy configured yet — a valid state, not an error the user needs to see
    } finally {
      setLoading(false)
    }
  }, [insurerId])

  useEffect(() => {
    refresh()
  }, [refresh])

  const save = useCallback(
    async (next: BidRules) => {
      setSaving(true)
      setError(null)
      try {
        await apiRequest(`/api/insurers/${insurerId}/strategy`, { method: 'PUT', body: JSON.stringify(next) })
        setRules(next)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save strategy')
        throw err
      } finally {
        setSaving(false)
      }
    },
    [insurerId],
  )

  return { rules, loading, saving, error, refresh, save }
}
