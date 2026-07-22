import { useEffect, useState } from 'react'
import { useInsurerId } from '../App'
import { apiRequest } from '../lib/api'

interface BidHistoryRow {
  auctionId: string
  bidPrice: number
  proposedPremium: number
  valid: boolean
  won: boolean
  createdAt: string
}

export default function AuditLog() {
  const insurerId = useInsurerId()
  const [bids, setBids] = useState<BidHistoryRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiRequest<{ bids: BidHistoryRow[] }>(`/api/insurers/${insurerId}/bids`)
      .then((res) => setBids(res.bids))
      .finally(() => setLoading(false))
  }, [insurerId])

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4">
        <h3 className="text-sm font-semibold text-navy">Bid audit log</h3>
        <p className="text-xs text-slate-500">Every bid your agent has placed, in order.</p>
      </div>
      <table className="w-full text-sm">
        <thead className="text-xs uppercase text-slate-500">
          <tr>
            <th className="px-5 py-2 text-left font-medium">Time</th>
            <th className="px-5 py-2 text-left font-medium">Auction</th>
            <th className="px-5 py-2 text-right font-medium">Bid (€)</th>
            <th className="px-5 py-2 text-right font-medium">Premium (€/yr)</th>
            <th className="px-5 py-2 text-left font-medium">Outcome</th>
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                Loading…
              </td>
            </tr>
          )}
          {!loading && bids.length === 0 && (
            <tr>
              <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                No bids placed yet.
              </td>
            </tr>
          )}
          {bids.map((b, i) => (
            <tr key={`${b.auctionId}-${i}`} className="border-t border-slate-100">
              <td className="px-5 py-2 text-slate-500">{new Date(b.createdAt).toLocaleString()}</td>
              <td className="px-5 py-2 font-mono text-xs text-slate-600">{b.auctionId.slice(0, 8)}</td>
              <td className="px-5 py-2 text-right">{b.bidPrice.toFixed(2)}</td>
              <td className="px-5 py-2 text-right">{b.proposedPremium.toLocaleString()}</td>
              <td className="px-5 py-2">
                {!b.valid ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">Excluded</span>
                ) : b.won ? (
                  <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">Won</span>
                ) : (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">Lost</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
