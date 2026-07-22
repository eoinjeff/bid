import { API_BASE_URL, getStoredToken } from './api'

const WS_BASE_URL = API_BASE_URL.replace(/^http/, 'ws')

export interface MarketEvent {
  event: 'bid_received' | 'auction_closed'
  auctionId: string
  insurerAgentId?: string
  bidPrice?: number
  proposedPremium?: number
  status?: string
  winnerId?: string
}

/**
 * Auto-reconnecting WebSocket for the dashboard-wide auction feed
 * (`GET /api/auctions/stream`, proxied by api-gateway with `ws: true`).
 * Reconnects with exponential backoff (1s -> 2s -> 4s ... capped at 30s).
 * `useAuctionFeed` falls back to polling if this never manages to connect.
 */
export class ReconnectingMarketFeed {
  private socket: WebSocket | null = null
  private backoffMs = 1000
  private stopped = false

  constructor(
    private readonly onEvent: (event: MarketEvent) => void,
    private readonly onStatusChange: (connected: boolean) => void,
  ) {}

  connect(): void {
    this.stopped = false
    this.open()
  }

  private open(): void {
    const token = getStoredToken()
    const url = `${WS_BASE_URL}/api/auctions/stream${token ? `?token=${encodeURIComponent(token)}` : ''}`
    const socket = new WebSocket(url)
    this.socket = socket

    socket.onopen = () => {
      this.backoffMs = 1000
      this.onStatusChange(true)
    }

    socket.onmessage = (message) => {
      try {
        this.onEvent(JSON.parse(message.data as string) as MarketEvent)
      } catch {
        // ignore malformed frame
      }
    }

    socket.onclose = () => {
      this.onStatusChange(false)
      if (!this.stopped) this.scheduleReconnect()
    }

    socket.onerror = () => {
      socket.close()
    }
  }

  private scheduleReconnect(): void {
    setTimeout(() => {
      if (!this.stopped) this.open()
    }, this.backoffMs)
    this.backoffMs = Math.min(this.backoffMs * 2, 30_000)
  }

  close(): void {
    this.stopped = true
    this.socket?.close()
  }
}
