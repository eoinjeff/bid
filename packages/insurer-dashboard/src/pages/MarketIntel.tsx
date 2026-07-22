import { useInsurerId } from '../App'
import { useMarketData } from '../hooks/useMarketData'
import { RiskSegmentChart } from '../components/RiskSegmentChart'

export default function MarketIntel() {
  const insurerId = useInsurerId()
  const { segments, analytics } = useMarketData(insurerId)

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h3 className="mb-4 text-sm font-semibold text-navy">Clearing price by segment</h3>
        <RiskSegmentChart segments={segments} />
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h3 className="mb-4 text-sm font-semibold text-navy">Best segments</h3>
        <table className="w-full text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-2 py-2 text-left font-medium">Segment</th>
              <th className="px-2 py-2 text-right font-medium">Auctions this week</th>
              <th className="px-2 py-2 text-right font-medium">Win rate</th>
              <th className="px-2 py-2 text-right font-medium">Avg clearing price</th>
              <th className="px-2 py-2 text-left font-medium">Recommended action</th>
            </tr>
          </thead>
          <tbody>
            {segments.length === 0 && (
              <tr>
                <td colSpan={5} className="px-2 py-8 text-center text-slate-400">
                  No segment-level data yet — this needs {segments.length} auctions of history minimum.
                  {analytics && analytics.bidsPlaced > 0 && ' Overall analytics are available on the Overview page.'}
                </td>
              </tr>
            )}
            {segments.map((s) => (
              <tr key={s.segment} className="border-t border-slate-100">
                <td className="px-2 py-2 font-medium text-navy">{s.segment}</td>
                <td className="px-2 py-2 text-right">{s.auctionsThisWeek}</td>
                <td className="px-2 py-2 text-right">{Math.round(s.winRate * 100)}%</td>
                <td className="px-2 py-2 text-right">€{s.avgClearingPrice.toFixed(0)}</td>
                <td className="px-2 py-2 text-slate-500">—</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
