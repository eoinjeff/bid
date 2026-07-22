import type { ReactNode } from 'react'
import type { BidRules } from '@datavault/shared'

interface RuleBuilderProps {
  rules: BidRules
  onChange: (rules: BidRules) => void
}

const AGE_BANDS = ['18-25', '26-35', '36-50', '51-65', '65+']
const VALUE_BANDS = ['0-10k', '10k-20k', '20k-30k', '30k-50k', '50k-75k', '75k+']

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</span>
      {children}
    </label>
  )
}

/**
 * `BidRules` is a fixed record, not an open rule DSL — so rather than a
 * generic IF/THEN row builder, this edits its named fields directly.
 * `excludedAgeBands`/`excludedPostcodeAreas` are the closest things to
 * "conditions"; the pricing knobs (baseLeadPrice, ncbMultiplier,
 * claimsPenalty, aggressiveMode) are the "actions".
 */
export function RuleBuilder({ rules, onChange }: RuleBuilderProps) {
  function update<K extends keyof BidRules>(key: K, value: BidRules[K]) {
    onChange({ ...rules, [key]: value })
  }

  function toggleAgeBand(band: string) {
    const excluded = rules.excludedAgeBands.includes(band)
      ? rules.excludedAgeBands.filter((b) => b !== band)
      : [...rules.excludedAgeBands, band]
    update('excludedAgeBands', excluded)
  }

  return (
    <div className="space-y-6 rounded-lg border border-slate-200 bg-white p-5">
      <div>
        <h3 className="mb-2 text-sm font-semibold text-navy">Exclude age bands</h3>
        <div className="flex flex-wrap gap-2">
          {AGE_BANDS.map((band) => (
            <button
              key={band}
              type="button"
              onClick={() => toggleAgeBand(band)}
              className={
                rules.excludedAgeBands.includes(band)
                  ? 'rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-700'
                  : 'rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600'
              }
            >
              {band}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Field label="Min NCB years">
          <input
            type="number"
            value={rules.minNcbYears}
            onChange={(e) => update('minNcbYears', Number(e.target.value))}
            className="rounded-md border border-slate-300 px-2 py-1.5"
          />
        </Field>
        <Field label="Max claims (3yr)">
          <input
            type="number"
            value={rules.maxClaimsLast3Years}
            onChange={(e) => update('maxClaimsLast3Years', Number(e.target.value))}
            className="rounded-md border border-slate-300 px-2 py-1.5"
          />
        </Field>
        <Field label="Max vehicle value band">
          <select
            value={rules.maxVehicleValueBand}
            onChange={(e) => update('maxVehicleValueBand', e.target.value)}
            className="rounded-md border border-slate-300 px-2 py-1.5"
          >
            {VALUE_BANDS.map((band) => (
              <option key={band} value={band}>
                {band}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Base lead price (€)">
          <input
            type="number"
            step="0.01"
            value={rules.baseLeadPrice}
            onChange={(e) => update('baseLeadPrice', Number(e.target.value))}
            className="rounded-md border border-slate-300 px-2 py-1.5"
          />
        </Field>
        <Field label="NCB multiplier">
          <input
            type="number"
            step="0.01"
            value={rules.ncbMultiplier}
            onChange={(e) => update('ncbMultiplier', Number(e.target.value))}
            className="rounded-md border border-slate-300 px-2 py-1.5"
          />
        </Field>
        <Field label="Claims penalty (€)">
          <input
            type="number"
            step="0.01"
            value={rules.claimsPenalty}
            onChange={(e) => update('claimsPenalty', Number(e.target.value))}
            className="rounded-md border border-slate-300 px-2 py-1.5"
          />
        </Field>
        <Field label="Max daily budget (€)">
          <input
            type="number"
            value={rules.maxDailyBudget}
            onChange={(e) => update('maxDailyBudget', Number(e.target.value))}
            className="rounded-md border border-slate-300 px-2 py-1.5"
          />
        </Field>
        <Field label="Max bids / hour">
          <input
            type="number"
            value={rules.maxBidsPerHour}
            onChange={(e) => update('maxBidsPerHour', Number(e.target.value))}
            className="rounded-md border border-slate-300 px-2 py-1.5"
          />
        </Field>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={rules.aggressiveMode}
          onChange={(e) => update('aggressiveMode', e.target.checked)}
        />
        Aggressive mode (bid at ceiling, not floor, of the eligible range)
      </label>
    </div>
  )
}
