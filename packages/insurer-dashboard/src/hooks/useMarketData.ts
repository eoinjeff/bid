import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../lib/api'

export interface InsurerAnalytics {
  insurerAgentId: string
  bidsPlaced: number
  wins: number
  winRate: number
  avgLeadCost: number
}

export interface SegmentBreakdown {
  segment: string
  auctionsThisWeek: number
  winRate: number
  avgClearingPrice: number
}

/**
 * Backs `Overview.tsx`'s KPI strip and `MarketIntel.tsx`'s segment tables.
 *
 * `GET /api/insurers/:id/analytics` (real, backed by exchange-service's
 * `bid_history` table) is the only aggregate endpoint that exists at
 * TRL 5 — it gives overall win rate / bids placed / avg lead cost. Segment
 * -level breakdowns (by age band, postcode area, etc.) need a dedicated
 * aggregate query exchange-service doesn't expose yet.
 * TODO: add a `GET /api/insurers/:id/analytics/segments` endpoint backed by
 * a `GROUP BY` over `bid_history` joined against the risk vector each bid
 * was placed against (not currently persisted per-bid — only the auction's
 * risk vector lives transiently in ASTRA) before wiring `segments` below to
 * anything other than an empty, "not enough data yet" state.
 */
export function useMarketData(insurerId: string) {
  const [analytics, setAnalytics] = useState<InsurerAnalytics | null>(null)
  const [segments] = useState<SegmentBreakdown[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiRequest<InsurerAnalytics>(`/api/insurers/${insurerId}/analytics`)
      setAnalytics(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load market data')
    } finally {
      setLoading(false)
    }
  }, [insurerId])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { analytics, segments, loading, error, refresh }
}
