import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Wrench, Check, X, ChevronDown, ChevronUp, FileCode2 } from 'lucide-react'
import Shell from '../components/Shell.jsx'
import { useApp } from '../context/AppContext.jsx'
import { pollArtifact } from '../lib/api.js'

function Badge({ ok, label }) {
  if (ok) {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded border border-green-500/20 bg-green-500/10 text-green-400 font-medium">
        <Check className="w-3 h-3" />{label}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded border border-red-500/20 bg-red-500/10 text-red-400 font-medium">
      <X className="w-3 h-3" />{label}
    </span>
  )
}

function CodeBlock({ title, code, lang, accent }) {
  return (
    <div className="flex-1 min-w-0">
      <p className="text-xs text-muted-foreground mb-1.5 font-semibold uppercase tracking-wider" style={{ color: accent }}>{title}</p>
      <pre className="bg-secondary/50 border border-border rounded-lg p-4 text-xs text-foreground font-mono overflow-x-auto leading-relaxed whitespace-pre-wrap">
        {code || 'No code'}
      </pre>
    </div>
  )
}

function RemediationCard({ rem, finding, index }) {
  const [expanded, setExpanded] = useState(true)
  const v = rem.validation || {}

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-500"
      style={{ animationDelay: `${index * 80}ms`, animationFillMode: 'both' }}>
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center justify-between px-5 py-4 cursor-pointer bg-transparent border-0 text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Wrench className="w-4 h-4 text-accent shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">
              {finding?.title || `Remediation ${index + 1}`}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5 font-mono">{rem.file_path}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge ok={v.terraform_fmt_ok} label="fmt" />
          <Badge ok={v.checkov_passed} label="checkov" />
          {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-border px-5 py-4 space-y-4">
          {v.notes && <p className="text-xs text-muted-foreground italic">{v.notes}</p>}

          <div className="flex gap-4" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
            <CodeBlock title="Original" code={rem.original} accent="#ef4444" />
            <CodeBlock title="Fixed" code={rem.fixed} accent="#10b981" />
          </div>

          {rem.diff_unified && (
            <div>
              <p className="text-xs text-muted-foreground mb-1.5 font-semibold uppercase tracking-wider">Unified Diff</p>
              <pre className="bg-secondary/30 border border-border rounded-lg p-4 text-xs font-mono overflow-x-auto leading-relaxed whitespace-pre-wrap text-muted-foreground">
                {rem.diff_unified}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function RemediationPage() {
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

  const badge = <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-accent/20 bg-accent/10 text-accent">Remediation</span>

  if (loading) return (
    <Shell statusBadge={badge}>
      <div className="space-y-4">{[...Array(2)].map((_, i) => <div key={i} className="bg-card border border-border rounded-xl h-40 animate-pulse" />)}</div>
    </Shell>
  )

  const remediations = artifactData?.remediations || []
  const findings = artifactData?.findings || []
  const findingMap = Object.fromEntries(findings.map(f => [f.id, f]))

  return (
    <Shell statusBadge={badge}>
      <div className="mb-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <h1 className="text-3xl font-bold text-foreground tracking-tight">Auto-Remediation</h1>
        <p className="text-sm text-muted-foreground mt-1.5">
          {remediations.length} fix{remediations.length !== 1 ? 'es' : ''} generated and validated with terraform fmt + Checkov
        </p>
      </div>

      {remediations.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 animate-in fade-in duration-500">
          <FileCode2 className="w-12 h-12 text-muted-foreground/30 mb-3" />
          <p className="text-sm text-muted-foreground">No remediations were generated for this analysis.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {remediations.map((rem, i) => (
            <RemediationCard key={i} rem={rem} finding={findingMap[rem.finding_id]} index={i} />
          ))}
        </div>
      )}
    </Shell>
  )
}
