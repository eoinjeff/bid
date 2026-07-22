import type { BidFeedRow } from '../hooks/useAuctionFeed'

interface BidFeedProps {
  bids: BidFeedRow[]
  connected: boolean
}

/**
 * Live table of the last 20 bids across the market. TRL 5 note: the feed
 * is currently market-wide (every insurer's bids), not scoped to "your
 * bids only" — a real deployment would likely want to redact competitor
 * bid amounts for anti-collusion reasons before shipping this beyond a
 * demo. See `useAuctionFeed.ts`.
 */
export function BidFeed({ bids, connected }: BidFeedProps) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h3 className="text-sm font-semibold text-navy">Live bid feed</h3>
        <span className={`flex items-center gap-1.5 text-xs ${connected ? 'text-green-600' : 'text-slate-400'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-green-500' : 'bg-slate-300'}`} />
          {connected ? 'Live' : 'Reconnecting…'}
        </span>
      </div>
      <div className="max-h-80 overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-surface text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Time</th>
              <th className="px-4 py-2 text-left font-medium">Insurer</th>
              <th className="px-4 py-2 text-right font-medium">Bid (€)</th>
              <th className="px-4 py-2 text-right font-medium">Premium (€/yr)</th>
            </tr>
          </thead>
          <tbody>
            {bids.map((bid, i) => (
              <tr key={`${bid.time}-${i}`} className="border-t border-slate-100">
                <td className="px-4 py-2 text-slate-500">{bid.time}</td>
                <td className="px-4 py-2 font-medium text-navy">{bid.insurerAgentId}</td>
                <td className="px-4 py-2 text-right text-slate-700">{bid.bidPrice.toFixed(2)}</td>
                <td className="px-4 py-2 text-right text-slate-700">{bid.proposedPremium.toLocaleString()}</td>
              </tr>
            ))}
            {bids.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                  Waiting for bids…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
