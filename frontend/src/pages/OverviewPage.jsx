import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Shield, DollarSign, AlertTriangle, ChevronRight, Wrench, FileCode2,
} from 'lucide-react'
import {
  Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer, Tooltip,
} from 'recharts'
import Shell from '../components/Shell.jsx'
import { useApp } from '../context/AppContext.jsx'
import { pollArtifact } from '../lib/api.js'

const SEVERITY_ORDER = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFO: 4 }

function severityColor(s) {
  const sev = (s || '').toUpperCase()
  if (sev === 'CRITICAL') return { color: '#ef4444', bg: 'rgba(239,68,68,0.08)', border: 'rgba(239,68,68,0.2)' }
  if (sev === 'HIGH') return { color: '#f97316', bg: 'rgba(249,115,22,0.08)', border: 'rgba(249,115,22,0.2)' }
  if (sev === 'MEDIUM') return { color: '#fbbf24', bg: 'rgba(251,191,36,0.08)', border: 'rgba(251,191,36,0.2)' }
  if (sev === 'LOW') return { color: '#60a5fa', bg: 'rgba(96,165,250,0.08)', border: 'rgba(96,165,250,0.2)' }
  return { color: '#888898', bg: 'rgba(136,136,152,0.08)', border: 'rgba(136,136,152,0.2)' }
}

function scoreColor(v) {
  if (v >= 70) return '#4ade80'
  if (v >= 40) return '#fbbf24'
  return '#ef4444'
}

function pillarLabel(key) {
  return (key || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

function SeverityPill({ severity }) {
  const c = severityColor(severity)
  return (
    <span className="text-xs rounded-full px-2 py-0.5 border font-medium shrink-0 uppercase" style={{ color: c.color, background: c.bg, borderColor: c.border }}>
      {severity}
    </span>
  )
}

function PillarCard({ name, score, delay = 0 }) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: `${delay}ms`, animationFillMode: 'both' }}>
      <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2 truncate">{name}</p>
      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl font-bold tracking-tight" style={{ color: scoreColor(score) }}>{score}</span>
        <span className="text-sm text-muted-foreground">/100</span>
      </div>
      <div className="w-full h-1.5 bg-secondary rounded-full mt-2.5 overflow-hidden">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${score}%`, background: scoreColor(score) }} />
      </div>
    </div>
  )
}

function Skeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-4">
        {[...Array(6)].map((_, i) => <div key={i} className="bg-card border border-border rounded-xl h-24 animate-pulse" />)}
      </div>
      <div className="bg-card border border-border rounded-xl h-80 animate-pulse" />
    </div>
  )
}

export default function OverviewPage() {
  const { jobId } = useParams()
  const navigate = useNavigate()
  const { artifactData, setArtifactData, setAnalysisId } = useApp()
  const [loading, setLoading] = useState(!artifactData)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (jobId) setAnalysisId(jobId)
  }, [jobId, setAnalysisId])

  useEffect(() => {
    if (artifactData?.status === 'completed') { setLoading(false); return }
    if (!jobId) return
    pollArtifact(jobId)
      .then(d => { setArtifactData(d); setLoading(false) })
      .catch(err => { setError(err.message); setLoading(false) })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId])

  const badge = <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-green-500/20 bg-green-500/10 text-green-400">Analysis Complete</span>

  if (loading) return <Shell statusBadge={badge}><Skeleton /></Shell>
  if (error) return (
    <Shell statusBadge={badge}>
      <div className="flex items-center gap-2 p-5 rounded-xl bg-red-500/5 border border-red-500/20">
        <AlertTriangle className="w-4 h-4 text-red-400" /><span className="text-sm text-red-400">{error}</span>
      </div>
    </Shell>
  )

  const d = artifactData
  if (!d) return null

  const scores = d.pillar_scores || {}
  const radar = d.pillar_radar
  const findings = d.findings || []
  const cost = d.cost_report
  const remediations = d.remediations || []

  const radarData = radar ? radar.labels.map((label, i) => ({
    pillar: label, score: radar.values[i], fullMark: 100,
  })) : []

  const sortedFindings = [...findings].sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 5) - (SEVERITY_ORDER[b.severity] ?? 5))
  const topFindings = sortedFindings.slice(0, 5)

  const critCount = findings.filter(f => f.severity === 'CRITICAL').length
  const highCount = findings.filter(f => f.severity === 'HIGH').length

  return (
    <Shell statusBadge={badge}>
      {/* Header */}
      <div className="flex items-start justify-between mb-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div>
          <h1 className="text-3xl font-bold text-foreground tracking-tight">WAF Review</h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            {findings.length} findings across 6 pillars
            {cost ? ` \u00B7 $${cost.total_monthly_usd?.toFixed(2)}/mo estimated` : ''}
          </p>
        </div>
      </div>

      {/* Pillar score cards */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        {Object.entries(scores).map(([key, val], i) => (
          <PillarCard key={key} name={pillarLabel(key)} score={val} delay={i * 50} />
        ))}
      </div>

      {/* Main grid: Radar + Top findings */}
      <div className="grid gap-4 mb-4" style={{ gridTemplateColumns: '1fr 1fr' }}>

        {/* Radar chart */}
        <div className="bg-card border border-border rounded-xl p-5 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '300ms', animationFillMode: 'both' }}>
          <p className="text-sm font-semibold text-foreground mb-1">Pillar Radar</p>
          <p className="text-xs text-muted-foreground mb-3">Scores across 6 AWS WAF pillars</p>
          {radarData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <RadarChart data={radarData} outerRadius="75%">
                <PolarGrid stroke="var(--color-border)" />
                <PolarAngleAxis dataKey="pillar" tick={{ fill: 'var(--color-muted-foreground)', fontSize: 10 }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: 'var(--color-muted-foreground)', fontSize: 9 }} />
                <Radar name="Score" dataKey="score" stroke="#10b981" fill="#10b981" fillOpacity={0.2} strokeWidth={2} />
                <Tooltip contentStyle={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 11 }} />
              </RadarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-64 flex items-center justify-center text-muted-foreground text-sm">No radar data</div>
          )}
        </div>

        {/* Top findings */}
        <div className="bg-card border border-border rounded-xl p-5 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '350ms', animationFillMode: 'both' }}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm font-semibold text-foreground">Top Findings</p>
              <p className="text-xs text-muted-foreground mt-0.5">{critCount} critical, {highCount} high</p>
            </div>
            <button onClick={() => navigate(`/findings/${jobId}`)} className="text-xs text-accent flex items-center gap-1 hover:underline bg-transparent border-0 cursor-pointer">
              View all <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <div className="space-y-3">
            {topFindings.map((f, i) => (
              <div key={f.id} className="flex items-start gap-2 animate-in fade-in" style={{ animationDelay: `${400 + i * 60}ms`, animationFillMode: 'both' }}>
                <SeverityPill severity={f.severity} />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground leading-snug">{f.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed line-clamp-2">{f.recommendation}</p>
                </div>
              </div>
            ))}
            {topFindings.length === 0 && <p className="text-xs text-muted-foreground">No findings detected.</p>}
          </div>
        </div>
      </div>

      {/* Bottom row: Cost + Remediations */}
      <div className="grid grid-cols-2 gap-4">
        {/* Cost card */}
        <div className="bg-card border border-border rounded-xl p-5 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '400ms', animationFillMode: 'both' }}>
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold text-foreground">Cost Report</p>
            <button onClick={() => navigate(`/cost/${jobId}`)} className="text-xs text-accent flex items-center gap-1 hover:underline bg-transparent border-0 cursor-pointer">
              Details <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          {cost ? (
            <>
              <div className="flex items-baseline gap-1 mb-2">
                <DollarSign className="w-4 h-4 text-muted-foreground" />
                <span className="text-2xl font-bold text-foreground">${cost.total_monthly_usd?.toFixed(2)}</span>
                <span className="text-sm text-muted-foreground">/mo</span>
              </div>
              {cost.total_monthly_after_remediation != null && (
                <p className="text-xs text-muted-foreground">
                  After remediation: ${cost.total_monthly_after_remediation.toFixed(2)}/mo
                </p>
              )}
              <div className="mt-3 space-y-1.5">
                {(cost.breakdown || []).slice(0, 4).map((row, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground truncate mr-2">{row.resource}</span>
                    <span className="font-mono text-foreground">${row.monthly_cost_usd?.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">No cost data available.</p>
          )}
        </div>

        {/* Remediation summary card */}
        <div className="bg-card border border-border rounded-xl p-5 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '450ms', animationFillMode: 'both' }}>
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold text-foreground">Auto-Remediation</p>
            {remediations.length > 0 && (
              <button onClick={() => navigate(`/remediation/${jobId}`)} className="text-xs text-accent flex items-center gap-1 hover:underline bg-transparent border-0 cursor-pointer">
                View diffs <ChevronRight className="w-3 h-3" />
              </button>
            )}
          </div>
          {remediations.length > 0 ? (
            <div className="space-y-3">
              {remediations.map((r, i) => (
                <div key={i} className="flex items-start gap-2">
                  <Wrench className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground">{r.file_path}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-xs px-1.5 py-0.5 rounded border ${r.validation?.terraform_fmt_ok ? 'text-green-400 border-green-500/20 bg-green-500/10' : 'text-red-400 border-red-500/20 bg-red-500/10'}`}>
                        fmt {r.validation?.terraform_fmt_ok ? 'ok' : 'fail'}
                      </span>
                      <span className={`text-xs px-1.5 py-0.5 rounded border ${r.validation?.checkov_passed ? 'text-green-400 border-green-500/20 bg-green-500/10' : 'text-red-400 border-red-500/20 bg-red-500/10'}`}>
                        checkov {r.validation?.checkov_passed ? 'pass' : 'fail'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-6">
              <FileCode2 className="w-8 h-8 text-muted-foreground/40 mb-2" />
              <p className="text-xs text-muted-foreground">No remediations generated.</p>
            </div>
          )}
        </div>
      </div>
    </Shell>
  )
}
