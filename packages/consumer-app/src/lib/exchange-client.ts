import type { AuctionResult } from '@datavault/shared'
import { apiRequest } from './pod-client.js'

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000'
const WS_BASE_URL = API_BASE_URL.replace(/^http/, 'ws')

export async function initiateAuction(params: {
  userId: string
  consentToken: string
  consentedFields: string[]
  coverTypeRequested: string
}): Promise<{ auctionId: string }> {
  return apiRequest('/api/auctions/initiate', { method: 'POST', body: JSON.stringify(params) })
}

export async function getAuction(auctionId: string): Promise<AuctionResult> {
  return apiRequest(`/api/auctions/${auctionId}`)
}

export async function selectQuote(auctionId: string, winnerId: string): Promise<void> {
  await apiRequest(`/api/auctions/${auctionId}/select`, { method: 'POST', body: JSON.stringify({ winnerId }) })
}

export async function listUserAuctions(userId: string): Promise<{ auctions: unknown[] }> {
  return apiRequest(`/api/auctions/user/${userId}`)
}

/** WebSocket URL for live auction updates — consumed by `hooks/useAuction.ts`. */
export function auctionStreamUrl(auctionId: string): string {
  return `${WS_BASE_URL}/api/auctions/${auctionId}/stream`
}
