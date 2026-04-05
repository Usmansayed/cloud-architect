import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ImageIcon, Code2, Tag, FileText, Layers } from 'lucide-react'
import Shell from '../components/Shell.jsx'
import { useApp } from '../context/AppContext.jsx'
import { pollArtifact } from '../lib/api.js'

function CodeViewer({ code }) {
  return (
    <pre className="bg-secondary/50 border border-border rounded-xl p-5 text-xs text-foreground font-mono overflow-x-auto leading-relaxed whitespace-pre-wrap max-h-[60vh]">
      {code}
    </pre>
  )
}

export default function DiagramPage() {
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

  const badge = <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-violet-500/20 bg-violet-500/10 text-violet-400">Diagram</span>

  if (loading) return (
    <Shell statusBadge={badge}>
      <div className="bg-card border border-border rounded-xl h-64 animate-pulse" />
    </Shell>
  )

  const generatedIac = artifactData?.generated_iac
  const generatedDiagram = artifactData?.generated_diagram
  const diagramSummary = artifactData?.inputs?.diagram_summary
  const hasComponents = diagramSummary?.components?.length > 0
  const hasNotes = !!diagramSummary?.notes
  const hasAnything = generatedIac || generatedDiagram || hasComponents || hasNotes

  if (!hasAnything) {
    return (
      <Shell statusBadge={badge}>
        <div className="flex flex-col items-center justify-center py-20 animate-in fade-in duration-500">
          <ImageIcon className="w-14 h-14 text-muted-foreground/20 mb-4" />
          <h2 className="text-lg font-semibold text-foreground mb-1">No diagram data</h2>
          <p className="text-sm text-muted-foreground max-w-sm text-center leading-relaxed">
            Upload an architecture diagram or Terraform files to generate visualizations and AI analysis.
          </p>
        </div>
      </Shell>
    )
  }

  return (
    <Shell statusBadge={badge}>
      <div className="mb-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <h1 className="text-3xl font-bold text-foreground tracking-tight">Diagram Analysis</h1>
        <p className="text-sm text-muted-foreground mt-1.5">
          {generatedDiagram
            ? 'Architecture visualization generated from your Terraform code'
            : 'AI-extracted infrastructure components and generated Terraform code'}
        </p>
      </div>

      {/* TerraVision generated diagram */}
      {generatedDiagram && (
        <div className="bg-card border border-border rounded-xl p-5 mb-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="flex items-center gap-2 mb-3">
            <Layers className="w-3.5 h-3.5 text-accent" />
            <p className="text-sm font-semibold text-foreground">Architecture Diagram</p>
            <span className="text-[10px] ml-auto rounded-full px-2 py-0.5 border border-accent/20 bg-accent/5 text-accent font-medium">
              TerraVision
            </span>
          </div>
          <div className="flex justify-center bg-secondary/30 rounded-lg p-4 border border-border/50">
            <img
              src={generatedDiagram}
              alt="Architecture diagram generated from Terraform"
              className="max-w-full max-h-[60vh] rounded-md object-contain"
            />
          </div>
        </div>
      )}

      {/* Components */}
      {hasComponents && (
        <div className="bg-card border border-border rounded-xl p-5 mb-4 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '50ms', animationFillMode: 'both' }}>
          <div className="flex items-center gap-2 mb-3">
            <Tag className="w-3.5 h-3.5 text-muted-foreground" />
            <p className="text-sm font-semibold text-foreground">Detected Components</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {diagramSummary.components.map((c, i) => (
              <span key={i} className="text-xs rounded-full px-3 py-1 border border-border bg-secondary text-foreground font-medium">
                {c}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Notes */}
      {hasNotes && (
        <div className="bg-card border border-border rounded-xl p-5 mb-4 animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '100ms', animationFillMode: 'both' }}>
          <div className="flex items-center gap-2 mb-2">
            <FileText className="w-3.5 h-3.5 text-muted-foreground" />
            <p className="text-sm font-semibold text-foreground">AI Interpretation</p>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">{diagramSummary.notes}</p>
        </div>
      )}

      {/* Generated IaC */}
      {generatedIac && (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: '150ms', animationFillMode: 'both' }}>
          <div className="flex items-center gap-2 mb-3">
            <Code2 className="w-4 h-4 text-accent" />
            <p className="text-sm font-semibold text-foreground">Generated Terraform</p>
          </div>
          <CodeViewer code={generatedIac} />
        </div>
      )}
    </Shell>
  )
}
