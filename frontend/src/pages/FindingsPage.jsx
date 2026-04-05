import { useEffect, useState, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { AlertTriangle, Filter } from 'lucide-react'
import Shell from '../components/Shell.jsx'
import { useApp } from '../context/AppContext.jsx'
import { pollArtifact } from '../lib/api.js'

const PILLARS = [
  'operational_excellence', 'security', 'reliability',
  'performance_efficiency', 'cost_optimization', 'sustainability',
]
const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO']

function pillarLabel(key) {
  return (key || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

function severityMeta(s) {
  const sev = (s || '').toUpperCase()
  if (sev === 'CRITICAL') return { color: '#ef4444', bg: 'rgba(239,68,68,0.08)', border: 'rgba(239,68,68,0.2)' }
  if (sev === 'HIGH') return { color: '#f97316', bg: 'rgba(249,115,22,0.08)', border: 'rgba(249,115,22,0.2)' }
  if (sev === 'MEDIUM') return { color: '#fbbf24', bg: 'rgba(251,191,36,0.08)', border: 'rgba(251,191,36,0.2)' }
  if (sev === 'LOW') return { color: '#60a5fa', bg: 'rgba(96,165,250,0.08)', border: 'rgba(96,165,250,0.2)' }
  return { color: '#888898', bg: 'rgba(136,136,152,0.08)', border: 'rgba(136,136,152,0.2)' }
}

function SeverityPill({ severity }) {
  const m = severityMeta(severity)
  return (
    <span className="text-xs rounded-full px-2.5 py-1 border font-semibold uppercase shrink-0"
      style={{ color: m.color, background: m.bg, borderColor: m.border }}>{severity}</span>
  )
}

function PillarBadge({ pillar }) {
  return (
    <span className="text-xs rounded-md px-2 py-0.5 border border-border bg-secondary text-muted-foreground font-medium capitalize shrink-0">
      {pillarLabel(pillar)}
    </span>
  )
}

function ToggleChip({ label, active, onClick }) {
  return (
    <button onClick={onClick} className={`text-xs px-2.5 py-1 rounded-full border font-medium transition-all duration-150 cursor-pointer ${
      active ? 'bg-accent/10 border-accent/30 text-accent' : 'bg-transparent border-border text-muted-foreground hover:text-foreground'
    }`}>{label}</button>
  )
}

export default function FindingsPage() {
  const { jobId } = useParams()
  const { artifactData, setArtifactData, setAnalysisId } = useApp()
  const [loading, setLoading] = useState(!artifactData)
  const [activePillars, setActivePillars] = useState(new Set())
  const [activeSeverities, setActiveSeverities] = useState(new Set())

  useEffect(() => { if (jobId) setAnalysisId(jobId) }, [jobId, setAnalysisId])

  useEffect(() => {
    if (artifactData?.status === 'completed') { setLoading(false); return }
    if (!jobId) return
    pollArtifact(jobId).then(d => { setArtifactData(d); setLoading(false) }).catch(() => setLoading(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId])

  const findings = artifactData?.findings || []

  const filtered = useMemo(() => {
    return findings.filter(f => {
      if (activePillars.size > 0 && !activePillars.has(f.pillar)) return false
      if (activeSeverities.size > 0 && !activeSeverities.has(f.severity)) return false
      return true
    })
  }, [findings, activePillars, activeSeverities])

  function togglePillar(p) {
    setActivePillars(prev => { const n = new Set(prev); n.has(p) ? n.delete(p) : n.add(p); return n })
  }
  function toggleSeverity(s) {
    setActiveSeverities(prev => { const n = new Set(prev); n.has(s) ? n.delete(s) : n.add(s); return n })
  }

  const badge = <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-yellow-500/20 bg-yellow-500/10 text-yellow-400">
    {findings.length} Findings
  </span>

  if (loading) return (
    <Shell statusBadge={badge}>
      <div className="space-y-4">
        {[...Array(4)].map((_, i) => <div key={i} className="bg-card border border-border rounded-xl h-20 animate-pulse" />)}
      </div>
    </Shell>
  )

  return (
    <Shell statusBadge={badge}>
      <div className="mb-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <h1 className="text-3xl font-bold text-foreground tracking-tight">Findings</h1>
        <p className="text-sm text-muted-foreground mt-1.5">{findings.length} issues across all WAF pillars</p>
      </div>

      {/* Filters */}
      <div className="bg-card border border-border rounded-xl p-4 mb-4 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '50ms', animationFillMode: 'both' }}>
        <div className="flex items-center gap-2 mb-2">
          <Filter className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Pillar</span>
        </div>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {PILLARS.map(p => <ToggleChip key={p} label={pillarLabel(p)} active={activePillars.has(p)} onClick={() => togglePillar(p)} />)}
        </div>
        <div className="flex items-center gap-2 mb-2">
          <AlertTriangle className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Severity</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SEVERITIES.map(s => <ToggleChip key={s} label={s} active={activeSeverities.has(s)} onClick={() => toggleSeverity(s)} />)}
        </div>
      </div>

      {/* Findings list */}
      <div className="bg-card border border-border rounded-xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '100ms', animationFillMode: 'both' }}>
        <div className="px-5 py-3 border-b border-border flex items-center justify-between">
          <span className="text-sm font-semibold text-foreground">
            {filtered.length === findings.length ? `${findings.length} findings` : `${filtered.length} of ${findings.length} findings`}
          </span>
        </div>
        {filtered.length === 0 && (
          <div className="px-5 py-10 text-center text-sm text-muted-foreground">No findings match the current filters.</div>
        )}
        {filtered.map((f, i) => {
          const m = severityMeta(f.severity)
          return (
            <div key={f.id} className="flex items-start gap-4 px-5 py-4 border-b border-border last:border-0 hover:bg-secondary/30 transition-colors animate-in fade-in"
              style={{ animationDelay: `${120 + i * 40}ms`, animationFillMode: 'both' }}>
              <div className="mt-0.5 shrink-0">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: m.bg, border: `1px solid ${m.border}` }}>
                  <AlertTriangle className="w-3.5 h-3.5" style={{ color: m.color }} />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <SeverityPill severity={f.severity} />
                  <PillarBadge pillar={f.pillar} />
                  <p className="text-sm font-semibold text-foreground leading-snug">{f.title}</p>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed mb-1.5">{f.description}</p>
                {f.evidence?.file_path && (
                  <p className="text-xs font-mono text-muted-foreground/70">
                    {f.evidence.file_path}{f.evidence.line_start ? `:${f.evidence.line_start}` : ''}{f.evidence.line_end ? `-${f.evidence.line_end}` : ''}
                    {f.evidence.reference ? ` (${f.evidence.reference})` : ''}
                  </p>
                )}
                {f.cost_impact?.estimated_monthly_delta_usd > 0 && (
                  <p className="text-xs text-yellow-400 mt-1">${f.cost_impact.estimated_monthly_delta_usd.toFixed(2)}/mo cost impact</p>
                )}
                {f.recommendation && (
                  <p className="text-xs text-accent/80 mt-1.5 leading-relaxed">{f.recommendation}</p>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </Shell>
  )
}
