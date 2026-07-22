import { createContext, useContext, useEffect, useState, type FormEvent } from 'react'
import { NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { API_BASE_URL, getStoredToken, setStoredToken } from './lib/api'
import Overview from './pages/Overview'
import BidStrategy from './pages/BidStrategy'
import MarketIntel from './pages/MarketIntel'
import AgentConfig from './pages/AgentConfig'
import AuditLog from './pages/AuditLog'

const InsurerIdContext = createContext<string | null>(null)

/** Consumed by every page below `App` to know which insurer's data to fetch. */
export function useInsurerId(): string {
  const id = useContext(InsurerIdContext)
  if (!id) throw new Error('useInsurerId() called outside an authenticated dashboard session')
  return id
}

const INSURER_ID_STORAGE_KEY = 'datavault.insurer.id'

function LoginGate({ onLogin }: { onLogin: (insurerId: string) => void }) {
  const [insurerId, setInsurerId] = useState('axa-ie-mock')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // A dev-only token mint (see api-gateway's user.routes.ts) — the
        // real sell-side login flow is out of scope for TRL 5.
        body: JSON.stringify({ userId: insurerId }),
      })
      const { token } = (await res.json()) as { token: string }
      setStoredToken(token)
      localStorage.setItem(INSURER_ID_STORAGE_KEY, insurerId)
      onLogin(insurerId)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface">
      <form onSubmit={handleSubmit} className="w-80 rounded-lg border border-slate-200 bg-white p-6">
        <h1 className="mb-1 text-xl font-bold text-navy">DataVault</h1>
        <p className="mb-6 text-sm text-slate-500">Insurer dashboard</p>
        <label className="mb-1 block text-xs font-medium uppercase text-slate-500">Insurer ID</label>
        <input
          value={insurerId}
          onChange={(e) => setInsurerId(e.target.value)}
          className="mb-4 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-navy py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}

const NAV_ITEMS = [
  { to: '/', label: 'Overview', end: true },
  { to: '/strategy', label: 'Bid Strategy' },
  { to: '/market', label: 'Market Intel' },
  { to: '/agent', label: 'Agent Config' },
  { to: '/audit', label: 'Audit Log' },
]

function Sidebar() {
  return (
    <aside className="w-56 shrink-0 bg-navy px-4 py-6">
      <h1 className="mb-8 px-2 text-lg font-bold text-white">DataVault</h1>
      <nav className="space-y-1">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `block rounded-md px-3 py-2 text-sm font-medium ${
                isActive ? 'bg-teal text-white' : 'text-slate-300 hover:bg-white/5'
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}

export default function App() {
  const [insurerId, setInsurerId] = useState<string | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (getStoredToken()) {
      setInsurerId(localStorage.getItem(INSURER_ID_STORAGE_KEY))
    }
  }, [])

  if (!insurerId) {
    return (
      <LoginGate
        onLogin={(id) => {
          setInsurerId(id)
          navigate('/')
        }}
      />
    )
  }

  return (
    <InsurerIdContext.Provider value={insurerId}>
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="flex-1 overflow-y-auto bg-surface p-6">
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/strategy" element={<BidStrategy />} />
            <Route path="/market" element={<MarketIntel />} />
            <Route path="/agent" element={<AgentConfig />} />
            <Route path="/audit" element={<AuditLog />} />
          </Routes>
        </main>
      </div>
    </InsurerIdContext.Provider>
  )
}
