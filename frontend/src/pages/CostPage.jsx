import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { DollarSign, TrendingDown, TrendingUp, ArrowRight } from 'lucide-react'
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from 'recharts'
import Shell from '../components/Shell.jsx'
import { useApp } from '../context/AppContext.jsx'
import { pollArtifact } from '../lib/api.js'

const PALETTE = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#6366f1', '#14b8a6']

function formatUSD(v) {
  if (v == null) return '-'
  return `$${Number(v).toFixed(2)}`
}

function Skeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">{[...Array(3)].map((_, i) => <div key={i} className="bg-card border border-border rounded-xl h-24 animate-pulse" />)}</div>
      <div className="bg-card border border-border rounded-xl h-64 animate-pulse" />
    </div>
  )
}

function KPICard({ label, value, sub, icon: Icon, accent, delay = 0 }) {
  return (
    <div className="bg-card border border-border rounded-xl p-5 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: `${delay}ms`, animationFillMode: 'both' }}>
      <div className="flex items-center gap-2 mb-1">
        {Icon && <Icon className="w-3.5 h-3.5 text-muted-foreground" />}
        <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{label}</span>
      </div>
      <p className="text-2xl font-bold tracking-tight" style={{ color: accent || 'var(--color-foreground)' }}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
    </div>
  )
}

export default function CostPage() {
  const { jobId } = useParams()
  const { artifactData, setArtifactData, setAnalysisId } = useApp()
  const [loading, setLoading] = useState(!artifactData)

  useEffect(() => { if (jobId) setAnalysisId(jobId) }, [jobId, setAnalysisId])

  useEffect(() => {
    if (artifactData?.status === 'completed') { setLoading(false); return }
    if (!jobId) return
    pollArtifact(jobId).then(d => { setArtifactData(d); setLoading(false) }).catch(() => setLoading(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId])

  const badge = <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-blue-500/20 bg-blue-500/10 text-blue-400">Cost Analysis</span>

  if (loading) return <Shell statusBadge={badge}><Skeleton /></Shell>

  const cost = artifactData?.cost_report
  if (!cost) return (
    <Shell statusBadge={badge}>
      <div className="flex flex-col items-center justify-center py-16 animate-in fade-in duration-500">
        <DollarSign className="w-10 h-10 text-muted-foreground/30 mb-3" />
        <p className="text-sm text-muted-foreground">No cost data available for this analysis.</p>
      </div>
    </Shell>
  )

  const breakdown = (cost.breakdown || []).filter(r => r.monthly_cost_usd > 0)
  const total = cost.total_monthly_usd ?? 0
  const afterRem = cost.total_monthly_after_remediation
  const delta = afterRem != null ? afterRem - total : null
  const DeltaIcon = delta != null ? (delta > 0 ? TrendingUp : TrendingDown) : null

  const donutData = breakdown.map(r => ({ name: r.resource, value: r.monthly_cost_usd }))
  const barData = breakdown.map(r => ({ name: r.resource.split('.').pop(), cost: r.monthly_cost_usd }))

  return (
    <Shell statusBadge={badge}>
      <div className="mb-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <h1 className="text-3xl font-bold text-foreground tracking-tight">Cost Analysis</h1>
        <p className="text-sm text-muted-foreground mt-1.5">Infracost estimated monthly spend</p>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        <KPICard label="Monthly Cost" value={formatUSD(total)} icon={DollarSign} accent="#F5F5F5" delay={0} />
        <KPICard
          label="After Remediation"
          value={afterRem != null ? formatUSD(afterRem) : 'N/A'}
          icon={DollarSign}
          accent={afterRem != null ? '#10b981' : undefined}
          delay={50}
        />
        <KPICard
          label="Delta"
          value={delta != null ? `${delta >= 0 ? '+' : ''}${formatUSD(delta)}` : 'N/A'}
          sub={delta != null ? (delta > 0 ? 'Slight increase' : 'Savings') : undefined}
          icon={DeltaIcon}
          accent={delta != null ? (delta > 0 ? '#f59e0b' : '#10b981') : undefined}
          delay={100}
        />
      </div>

      {/* Charts row */}
      <div className="grid gap-4 mb-5" style={{ gridTemplateColumns: '1fr 1fr' }}>
        {/* Donut */}
        <div className="bg-card border border-border rounded-xl p-5 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '150ms', animationFillMode: 'both' }}>
          <p className="text-sm font-semibold text-foreground mb-4">Cost Share</p>
          {donutData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={donutData} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3} dataKey="value" stroke="none">
                  {donutData.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                </Pie>
                <Tooltip
                  formatter={(v) => formatUSD(v)}
                  contentStyle={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 11 }}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-52 flex items-center justify-center text-muted-foreground text-sm">No breakdown data</div>
          )}
        </div>

        {/* Bar chart */}
        <div className="bg-card border border-border rounded-xl p-5 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '200ms', animationFillMode: 'both' }}>
          <p className="text-sm font-semibold text-foreground mb-4">Resource Costs</p>
          {barData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={barData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis type="number" tick={{ fill: 'var(--color-muted-foreground)', fontSize: 10 }} tickFormatter={v => `$${v}`} />
                <YAxis type="category" dataKey="name" tick={{ fill: 'var(--color-muted-foreground)', fontSize: 10 }} width={80} />
                <Tooltip formatter={(v) => formatUSD(v)} contentStyle={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 11 }} />
                <Bar dataKey="cost" fill="#10b981" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-52 flex items-center justify-center text-muted-foreground text-sm">No data</div>
          )}
        </div>
      </div>

      {/* Breakdown table */}
      <div className="bg-card border border-border rounded-xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '250ms', animationFillMode: 'both' }}>
        <div className="px-5 py-3 border-b border-border">
          <p className="text-sm font-semibold text-foreground">Full Breakdown</p>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground uppercase tracking-wider">
              <th className="text-left px-5 py-2.5 font-medium">Resource</th>
              <th className="text-right px-5 py-2.5 font-medium">Monthly USD</th>
            </tr>
          </thead>
          <tbody>
            {(cost.breakdown || []).map((row, i) => (
              <tr key={i} className="border-b border-border last:border-0 hover:bg-secondary/30 transition-colors">
                <td className="px-5 py-3 font-mono text-xs text-foreground">{row.resource}</td>
                <td className="px-5 py-3 text-right font-mono text-xs text-foreground">{formatUSD(row.monthly_cost_usd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {cost.assumptions?.length > 0 && (
          <div className="px-5 py-3 border-t border-border">
            <p className="text-xs text-muted-foreground/60 italic">{cost.assumptions.join(' ')}</p>
          </div>
        )}
      </div>
    </Shell>
  )
}
