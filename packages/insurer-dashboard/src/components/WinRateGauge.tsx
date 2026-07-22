import { RadialBar, RadialBarChart, ResponsiveContainer } from 'recharts'

interface WinRateGaugeProps {
  winRate: number // 0..1
  label?: string
}

export function WinRateGauge({ winRate, label = 'Win rate' }: WinRateGaugeProps) {
  const pct = Math.round(winRate * 100)
  const data = [{ name: label, value: pct, fill: pct >= 50 ? '#16A34A' : '#0D7377' }]

  return (
    <div className="relative flex h-32 w-32 items-center justify-center">
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart
          innerRadius="70%"
          outerRadius="100%"
          data={data}
          startAngle={90}
          endAngle={-270}
          barSize={10}
        >
          <RadialBar dataKey="value" background={{ fill: '#E2E8F0' }} cornerRadius={6} max={100} />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="absolute flex flex-col items-center">
        <span className="text-2xl font-bold text-navy">{pct}%</span>
        <span className="text-xs text-slate-500">{label}</span>
      </div>
    </div>
  )
}
