import { useInsurerId } from '../App'
import { useMarketData } from '../hooks/useMarketData'
import { useAuctionFeed } from '../hooks/useAuctionFeed'
import { WinRateGauge } from '../components/WinRateGauge'
import { BidFeed } from '../components/BidFeed'

function KpiCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-navy">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
    </div>
  )
}

export default function Overview() {
  const insurerId = useInsurerId()
  const { analytics, loading } = useMarketData(insurerId)
  const { recentBids, connected } = useAuctionFeed(insurerId)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <KpiCard
          label="Win rate"
          value={loading || !analytics ? '—' : `${Math.round(analytics.winRate * 100)}%`}
        />
        <KpiCard label="Bids placed" value={loading || !analytics ? '—' : String(analytics.bidsPlaced)} />
        <KpiCard
          label="Avg lead cost"
          value={loading || !analytics ? '—' : `€${analytics.avgLeadCost.toFixed(2)}`}
        />
        <KpiCard label="Wins" value={loading || !analytics ? '—' : String(analytics.wins)} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-1">
          <h3 className="mb-4 text-sm font-semibold text-navy">Win rate</h3>
          <div className="flex justify-center">
            <WinRateGauge winRate={analytics?.winRate ?? 0} />
          </div>
        </div>

        <div className="lg:col-span-2">
          <BidFeed bids={recentBids} connected={connected} />
        </div>
      </div>
    </div>
  )
}
