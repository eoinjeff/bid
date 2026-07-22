import { useEffect, useState } from 'react'
import { useInsurerId } from '../App'
import { apiRequest, ApiError } from '../lib/api'

export default function AgentConfig() {
  const insurerId = useInsurerId()
  const [state, setState] = useState<Record<string, unknown> | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [standingOrder, setStandingOrder] = useState(true)

  useEffect(() => {
    apiRequest<Record<string, unknown>>(`/api/insurers/${insurerId}/state`)
      .then(setState)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 503) setUnavailable(true)
      })
  }, [insurerId])

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase text-slate-500">ASTRA agent</p>
            <p className="text-lg font-semibold text-navy">BidderAgent_{insurerId}</p>
          </div>
          <span
            className={
              unavailable
                ? 'rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500'
                : 'rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700'
            }
          >
            {unavailable ? 'Unavailable' : 'Active'}
          </span>
        </div>
        {unavailable && (
          <p className="mt-3 text-sm text-slate-500">
            This agent's belief state isn't available yet — the underlying BDI plans in{' '}
            <code className="rounded bg-slate-100 px-1">BidderAgent.astra</code> are still a documented stub. See{' '}
            <code className="rounded bg-slate-100 px-1">packages/astra-auction/README.md</code>.
          </p>
        )}
        {!unavailable && state && (
          <pre className="mt-3 overflow-x-auto rounded-md bg-surface p-3 text-xs text-slate-600">
            {JSON.stringify(state, null, 2)}
          </pre>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-navy">Standing order</p>
            <p className="text-xs text-slate-500">When on, your agent auto-bids on every matching RFQ.</p>
          </div>
          <button
            onClick={() => setStandingOrder((v) => !v)}
            className={`h-6 w-11 rounded-full transition-colors ${standingOrder ? 'bg-teal' : 'bg-slate-300'}`}
          >
            <span
              className={`block h-5 w-5 translate-y-0.5 rounded-full bg-white transition-transform ${
                standingOrder ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-red-200 bg-red-50 p-5">
        <p className="text-sm font-semibold text-red-700">Danger zone</p>
        <p className="mt-1 text-xs text-red-600">
          Resets win history and budget counters for this agent. Cannot be undone.
        </p>
        <button className="mt-3 rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700">
          Reset agent beliefs
        </button>
      </div>
    </div>
  )
}
