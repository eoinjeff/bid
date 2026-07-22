import { useState } from 'react'
import type { BidRules } from '@datavault/shared'
import { useInsurerId } from '../App'
import { useBidStrategy } from '../hooks/useBidStrategy'
import { StrategyCard } from '../components/StrategyCard'
import { RuleBuilder } from '../components/RuleBuilder'

function defaultRules(insurerId: string): BidRules {
  return {
    insurerAgentId: insurerId,
    maxClaimsLast3Years: 1,
    minNcbYears: 0,
    excludedAgeBands: [],
    excludedPostcodeAreas: [],
    maxVehicleValueBand: '75k+',
    baseLeadPrice: 5,
    ncbMultiplier: 1.05,
    claimsPenalty: 1,
    aggressiveMode: false,
    maxDailyBudget: 500,
    maxBidsPerHour: 50,
    updatedAt: new Date().toISOString(),
  }
}

export default function BidStrategy() {
  const insurerId = useInsurerId()
  const { rules, loading, saving, save } = useBidStrategy(insurerId)
  const [draft, setDraft] = useState<BidRules | null>(null)
  const active = draft ?? rules ?? defaultRules(insurerId)

  async function handleSave() {
    await save({ ...active, updatedAt: new Date().toISOString() })
    setDraft(null)
  }

  if (loading) return <p className="text-sm text-slate-400">Loading strategy…</p>

  return (
    <div className="space-y-6">
      <StrategyCard rules={rules} />
      <RuleBuilder rules={active} onChange={setDraft} />
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="rounded-md bg-teal px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save strategy'}
        </button>
      </div>
    </div>
  )
}
