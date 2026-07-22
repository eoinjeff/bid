import type { BidRules } from '@datavault/shared'

interface StrategyCardProps {
  rules: BidRules | null
}

function countActiveConditions(rules: BidRules): number {
  return (
    rules.excludedAgeBands.length +
    rules.excludedPostcodeAreas.length +
    (rules.minNcbYears > 0 ? 1 : 0) +
    (rules.maxClaimsLast3Years >= 0 ? 1 : 0) +
    1 // maxVehicleValueBand always applies
  )
}

export function StrategyCard({ rules }: StrategyCardProps) {
  if (!rules) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-5 text-sm text-slate-500">
        No strategy configured yet — set your bid rules below and save to activate your agent.
      </div>
    )
  }

  return (
    <div className="grid grid-cols-3 gap-4 rounded-lg border border-slate-200 bg-white p-5">
      <div>
        <p className="text-xs uppercase text-slate-500">Active rules</p>
        <p className="text-2xl font-bold text-navy">{countActiveConditions(rules)}</p>
      </div>
      <div>
        <p className="text-xs uppercase text-slate-500">Mode</p>
        <p className="text-2xl font-bold text-navy">{rules.aggressiveMode ? 'Aggressive' : 'Conservative'}</p>
      </div>
      <div>
        <p className="text-xs uppercase text-slate-500">Last modified</p>
        <p className="text-sm font-medium text-slate-700">{new Date(rules.updatedAt).toLocaleString()}</p>
      </div>
    </div>
  )
}
