import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { SegmentBreakdown } from '../hooks/useMarketData'

interface RiskSegmentChartProps {
  segments: SegmentBreakdown[]
}

/**
 * Grouped bar chart: your average bid vs. market clearing price, by
 * segment. Renders an explanatory empty state rather than fabricated bars
 * — see `useMarketData.ts`'s TODO on the backing endpoint this needs.
 */
export function RiskSegmentChart({ segments }: RiskSegmentChartProps) {
  if (segments.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-300 text-sm text-slate-400">
        Not enough segment-level data yet
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={segments}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
        <XAxis dataKey="segment" tick={{ fontSize: 12 }} />
        <YAxis tick={{ fontSize: 12 }} />
        <Tooltip />
        <Legend />
        <Bar dataKey="avgClearingPrice" name="Market clearing price" fill="#94A3B8" radius={[4, 4, 0, 0]} />
        <Bar dataKey="winRate" name="Your win rate" fill="#0D7377" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}
