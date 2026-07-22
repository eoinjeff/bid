import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../lib/api'
import { ReconnectingMarketFeed, type MarketEvent } from '../lib/websocket'

const POLL_FALLBACK_INTERVAL_MS = 30_000

export interface BidFeedRow {
  time: string
  insurerAgentId: string
  bidPrice: number
  proposedPremium: number
}

/**
 * WebSocket hook for real-time auction event streaming, backing
 * `Overview.tsx`'s live bid feed.
 *
 * Connects to `WS /api/auctions/stream`. Receives `bid_received` and
 * `auction_closed` events (see `exchange-service/src/routes/auction_routes.py`
 * `stream_market` / `webhook_routes.py`). Maintains a rolling
 * `recentBids` list and `connected` status; auto-reconnects with
 * exponential backoff via `ReconnectingMarketFeed`. Falls back to polling
 * `GET /api/insurers/:id/analytics` every 30s if the socket never manages
 * to connect.
 */
export function useAuctionFeed(insurerId: string) {
  const [recentBids, setRecentBids] = useState<BidFeedRow[]>([])
  const [connected, setConnected] = useState(false)
  const feedRef = useRef<ReconnectingMarketFeed | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const handleEvent = useCallback((event: MarketEvent) => {
    if (event.event !== 'bid_received' || !event.insurerAgentId) return
    setRecentBids((prev) =>
      [
        {
          time: new Date().toLocaleTimeString(),
          insurerAgentId: event.insurerAgentId!,
          bidPrice: event.bidPrice ?? 0,
          proposedPremium: event.proposedPremium ?? 0,
        },
        ...prev,
      ].slice(0, 20),
    )
  }, [])

  useEffect(() => {
    const feed = new ReconnectingMarketFeed(handleEvent, (isConnected) => {
      setConnected(isConnected)
      if (isConnected && pollRef.current) {
        clearInterval(pollRef.current)
        pollRef.current = null
      } else if (!isConnected && !pollRef.current) {
        pollRef.current = setInterval(() => {
          apiRequest(`/api/insurers/${insurerId}/analytics`).catch(() => undefined)
        }, POLL_FALLBACK_INTERVAL_MS)
      }
    })
    feedRef.current = feed
    feed.connect()

    return () => {
      feed.close()
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [handleEvent, insurerId])

  return { recentBids, connected }
}
