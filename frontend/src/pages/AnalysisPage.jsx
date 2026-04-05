import { useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { CheckCircle2, Loader2, AlertCircle, Clock } from 'lucide-react'
import { useArtifactPoll } from '../hooks/useArtifactPoll.js'
import Shell from '../components/Shell.jsx'
import { useApp } from '../context/AppContext.jsx'

const STAGES = [
  { key: 'indexing_files',      label: 'Indexing files',          desc: 'Classifying uploads and computing hashes' },
  { key: 'generating_diagram',  label: 'Generating diagram',      desc: 'TerraVision building architecture visualization' },
  { key: 'running_checkov',     label: 'Running Checkov',         desc: 'Static security and compliance scanning' },
  { key: 'running_infracost',   label: 'Running Infracost',       desc: 'Estimating monthly cloud costs' },
  { key: 'synthesizing',        label: 'AI Synthesis',            desc: 'Bedrock evaluating against 6 WAF pillars' },
  { key: 'remediating',         label: 'Generating remediations', desc: 'Auto-fixing findings with validated Terraform' },
  { key: 'finalizing',          label: 'Finalizing',             desc: 'Computing cost deltas and assembling report' },
]

function stageIndex(stageName) {
  const idx = STAGES.findIndex(s => s.key === stageName)
  return idx >= 0 ? idx + 1 : 0
}

function formatElapsed(seconds) {
  if (seconds < 60) return `${seconds}s`
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}m ${s}s`
}

function StatusBadge({ status }) {
  if (status === 'completed') {
    return <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-green-500/20 bg-green-500/10 text-green-400">Complete</span>
  }
  if (status === 'failed') {
    return <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-red-500/20 bg-red-500/10 text-red-400">Failed</span>
  }
  return <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-yellow-500/20 bg-yellow-500/10 text-yellow-400">Analysing</span>
}

function StepRow({ stageIdx, activeIdx, isFailed, isLast }) {
  const stage = STAGES[stageIdx]
  const num = stageIdx + 1
  const isCompleted = num < activeIdx
  const isActive = num === activeIdx
  const isPending = num > activeIdx
  const isError = isFailed && isActive

  return (
    <div className="flex gap-4 items-start">
      <div className="w-5 shrink-0 flex flex-col items-center">
        <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
          isCompleted ? 'bg-accent'
          : isActive && !isError ? 'border-2 border-foreground bg-transparent'
          : isError ? 'border-2 border-red-400 bg-red-500/10'
          : 'border border-border bg-transparent'
        }`}>
          {isCompleted && <CheckCircle2 className="w-3 h-3 text-accent-foreground" strokeWidth={2.5} />}
          {isActive && !isError && <span className="w-2 h-2 rounded-full bg-foreground block animate-pulse" />}
          {isError && <AlertCircle className="w-3 h-3 text-red-400" />}
        </div>
        {!isLast && (
          <div className={`w-px mt-1 mb-1 transition-colors duration-300 ${isCompleted ? 'bg-accent' : 'bg-border'}`} style={{ height: 32 }} />
        )}
      </div>
      <div className={`flex-1 ${isLast ? 'pb-0' : 'pb-8'}`}>
        <p className={`text-sm font-medium transition-colors duration-300 ${isPending ? 'text-muted-foreground' : 'text-foreground'}`}>
          {stage.label}
        </p>
        {isActive && !isError && (
          <div className="flex items-center gap-1 mt-1">
            <Loader2 className="w-2.5 h-2.5 text-muted-foreground animate-spin shrink-0" />
            <span className="text-xs font-mono text-muted-foreground tracking-wide">Processing...</span>
          </div>
        )}
        {isPending && (
          <p className="text-xs text-muted-foreground/60 mt-0.5">{stage.desc}</p>
        )}
        {isCompleted && (
          <p className="text-xs text-muted-foreground/60 mt-0.5">Done</p>
        )}
      </div>
    </div>
  )
}

export default function AnalysisPage() {
  const { jobId } = useParams()
  const navigate = useNavigate()
  const { updateRunRecord, setArtifactData, setAnalysisId } = useApp()
  const { data, status, progress, error } = useArtifactPoll(jobId)

  const activeIdx = progress ? stageIndex(progress.stage) : 0
  const percent = progress?.percent ?? 0

  useEffect(() => {
    if (jobId) setAnalysisId(jobId)
  }, [jobId, setAnalysisId])

  useEffect(() => {
    if (status === 'completed' && data) {
      setArtifactData(data)
      updateRunRecord(jobId, { status: 'complete' })
      const t = setTimeout(() => navigate(`/overview/${jobId}`), 600)
      return () => clearTimeout(t)
    }
  }, [status, data, jobId, navigate, updateRunRecord, setArtifactData])

  useEffect(() => {
    if (status === 'failed') {
      updateRunRecord(jobId, { status: 'failed' })
    }
  }, [status, jobId, updateRunRecord])

  return (
    <Shell statusBadge={<StatusBadge status={status} />}>
      <div className="max-w-2xl">
        <div className="flex items-start justify-between mb-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div>
            <h1 className="text-3xl font-semibold text-foreground tracking-tight leading-tight">
              Analysing your infrastructure
            </h1>
            <p className="text-sm text-muted-foreground mt-2">
              Running static analysis, cost estimation, and AI reasoning across 6 WAF pillars.
            </p>
          </div>
          {percent > 0 && (
            <div className="flex items-center gap-2 mt-1 shrink-0">
              <Clock className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-xs font-mono text-muted-foreground">{percent}%</span>
            </div>
          )}
        </div>

        {/* Progress bar */}
        <div className="w-full h-1.5 bg-secondary rounded-full mb-6 overflow-hidden">
          <div
            className="h-full bg-accent rounded-full transition-all duration-700 ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>

        {/* Step tracker */}
        <div className="bg-card border border-border rounded-xl p-6 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '100ms', animationFillMode: 'both' }}>
          {STAGES.map((_, i) => (
            <StepRow
              key={i}
              stageIdx={i}
              activeIdx={activeIdx}
              isFailed={status === 'failed'}
              isLast={i === STAGES.length - 1}
            />
          ))}
        </div>

        {/* Error */}
        {status === 'failed' && (
          <div className="mt-6 bg-red-500/5 border border-red-500/20 rounded-xl p-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex items-center gap-2 mb-2">
              <AlertCircle className="w-4 h-4 text-red-400" />
              <span className="text-sm font-semibold text-red-400">Analysis failed</span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {error || data?.errors?.map(e => e.message).join('; ') || 'An unexpected error occurred.'}
            </p>
            <button onClick={() => navigate('/')} className="mt-4 border border-red-500/30 text-red-400 rounded-lg px-4 py-2 text-sm bg-transparent cursor-pointer hover:bg-red-500/10 transition-colors duration-150">
              Try again
            </button>
          </div>
        )}
      </div>
    </Shell>
  )
}
