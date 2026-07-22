import { useCallback, useEffect, useRef, useState } from 'react'
import type { AuctionResult } from '@datavault/shared'
import { auctionStreamUrl, getAuction, initiateAuction, selectQuote } from '../lib/exchange-client.js'
import { useWebOIDC } from './useWebOIDC.js'

const POLL_FALLBACK_INTERVAL_MS = 3000

/**
 * Manages a single auction's lifecycle from initiation through to a
 * selectable result: starts the auction, subscribes to
 * `GET /api/auctions/:id/stream` for live bid-count updates, and falls
 * back to polling `GET /api/auctions/:id` if the WebSocket connection
 * fails or drops (consistent with `exchange-service`'s own TRL 5 polling
 * fallback — see `services/astra_client.py`).
 */
export function useAuction() {
  const { session } = useWebOIDC()
  const [auctionId, setAuctionId] = useState<string | null>(null)
  const [result, setResult] = useState<AuctionResult | null>(null)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const wsRef = useRef<WebSocket | null>(null)

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [])

  const startPolling = useCallback((id: string) => {
    stopPolling()
    pollRef.current = setInterval(async () => {
      try {
        const latest = await getAuction(id)
        setResult(latest)
        if (latest.status === 'closed' || latest.status === 'cancelled') stopPolling()
      } catch {
        // transient — keep polling until the interval is explicitly stopped
      }
    }, POLL_FALLBACK_INTERVAL_MS)
  }, [stopPolling])

  const subscribe = useCallback(
    (id: string) => {
      try {
        const ws = new WebSocket(auctionStreamUrl(id))
        wsRef.current = ws
        ws.onopen = () => setConnected(true)
        ws.onmessage = (event) => {
          try {
            setResult(JSON.parse(event.data as string) as AuctionResult)
          } catch {
            // ignore malformed frame
          }
        }
        ws.onerror = () => {
          setConnected(false)
          startPolling(id)
        }
        ws.onclose = () => {
          setConnected(false)
        }
      } catch {
        startPolling(id)
      }
    },
    [startPolling],
  )

  const start = useCallback(
    async (consentToken: string, consentedFields: string[], coverTypeRequested: string) => {
      if (!session) throw new Error('Not authenticated')
      setError(null)
      const { auctionId: id } = await initiateAuction({
        userId: session.userId,
        consentToken,
        consentedFields,
        coverTypeRequested,
      })
      setAuctionId(id)
      subscribe(id)
      return id
    },
    [session, subscribe],
  )

  const select = useCallback(
    async (winnerId: string) => {
      if (!auctionId) throw new Error('No active auction')
      await selectQuote(auctionId, winnerId)
    },
    [auctionId],
  )

  useEffect(() => {
    return () => {
      wsRef.current?.close()
      stopPolling()
    }
  }, [stopPolling])

  return { auctionId, result, connected, error, start, select }
}
