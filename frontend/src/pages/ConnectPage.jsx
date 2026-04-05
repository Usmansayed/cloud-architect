import { useState, useRef, useCallback, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { submitAnalysis, getPreflight } from '../lib/api.js'

const IAC_ACCEPT = '.tf,.tfvars,.yaml,.yml,.json'
const DIAGRAM_ACCEPT = '.png,.jpg,.jpeg,.webp'

/* ---------- tiny inline SVGs ---------- */

function GithubIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
    </svg>
  )
}

function EyeIcon({ visible }) {
  return visible ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  )
}

function Spinner() {
  return (
    <svg style={{ width: 14, height: 14, marginRight: 6, flexShrink: 0 }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
      <path d="M12 2a10 10 0 0110 10" strokeLinecap="round">
        <animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.8s" repeatCount="indefinite" />
      </path>
    </svg>
  )
}

function UploadIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#52525B' }}>
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  )
}

function FilePill({ name, onRemove }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      background: '#1A1A1A', border: '1px solid #2A2A2A', borderRadius: 8,
      padding: '4px 10px', fontSize: 12, color: '#A1A1AA',
      fontFamily: 'var(--font-mono, JetBrains Mono, monospace)',
    }}>
      {name}
      <button onClick={onRemove} style={{
        background: 'none', border: 'none', color: '#52525B', cursor: 'pointer',
        padding: 0, lineHeight: 1, fontSize: 14,
      }} aria-label="Remove">&times;</button>
    </span>
  )
}

/* ---------- shared styles ---------- */

const inputBase = {
  background: 'transparent',
  border: '1px solid #2A2A2A',
  borderRadius: 8,
  padding: '10px 14px',
  fontSize: 13,
  color: '#F5F5F5',
  fontFamily: 'var(--font-mono, JetBrains Mono, monospace)',
  letterSpacing: '0.015em',
  outline: 'none',
  width: '100%',
  transition: 'border-color 150ms ease',
}

const cardStyle = {
  flex: 1,
  background: '#111111',
  border: '1px solid #1F1F1F',
  borderRadius: 14,
  padding: '24px 22px',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
}

/* ---------- ConnectPage ---------- */

export default function ConnectPage() {
  const navigate = useNavigate()
  const {
    setAnalysisId, addRunRecord,
    githubConnected, setGithubConnected,
    githubRepo, setGithubRepo,
    githubToken, setGithubToken,
    awsConnected, setAwsConnected,
    awsCreds, setAwsCreds,
  } = useApp()

  const [ghUrl, setGhUrl] = useState(githubRepo || '')
  const [ghToken, setGhToken] = useState(githubToken || '')
  const [showGhToken, setShowGhToken] = useState(false)
  const [awsKeyId, setAwsKeyId] = useState(awsCreds.accessKeyId || '')
  const [awsSecret, setAwsSecret] = useState(awsCreds.secretAccessKey || '')
  const [showAwsSecret, setShowAwsSecret] = useState(false)

  const [showUpload, setShowUpload] = useState(false)
  const [files, setFiles] = useState([])
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef(null)

  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState(null)
  const [preflight, setPreflight] = useState(null)

  useEffect(() => {
    getPreflight().then(setPreflight).catch(() => {})
  }, [])

  /* -- GitHub connect -- */
  function handleConnectGithub() {
    const url = ghUrl.trim()
    if (!url) return
    setGithubRepo(url)
    setGithubToken(ghToken.trim())
    setGithubConnected(true)
  }

  function handleDisconnectGithub() {
    setGithubConnected(false)
    setGithubRepo('')
    setGithubToken('')
    setGhUrl('')
    setGhToken('')
  }

  /* -- AWS connect -- */
  function handleConnectAws() {
    if (!awsKeyId.trim() || !awsSecret.trim()) return
    setAwsCreds({ accessKeyId: awsKeyId.trim(), secretAccessKey: awsSecret.trim() })
    setAwsConnected(true)
  }

  function handleDisconnectAws() {
    setAwsConnected(false)
    setAwsCreds({ accessKeyId: '', secretAccessKey: '' })
    setAwsKeyId('')
    setAwsSecret('')
  }

  /* -- file handling -- */
  const handleFiles = useCallback((fileList) => {
    const arr = Array.from(fileList)
    setFiles(prev => {
      const names = new Set(prev.map(f => f.name))
      return [...prev, ...arr.filter(f => !names.has(f.name))]
    })
    setErrorMsg(null)
  }, [])

  const handleDrop = useCallback((e) => {
    e.preventDefault()
    setDragActive(false)
    if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files)
  }, [handleFiles])

  const canSubmit = githubConnected || files.length > 0

  /* -- submit -- */
  async function handleSubmit() {
    if (!canSubmit || submitting) return
    setSubmitting(true)
    setErrorMsg(null)

    try {
      const params = {}

      if (githubConnected) {
        params.github_url = githubRepo
        if (githubToken) params.github_token = githubToken
      }

      if (files.length > 0) {
        params.files = files
      }

      if (awsConnected) {
        params.run_live_audit = true
        params.aws_access_key_id = awsCreds.accessKeyId
        params.aws_secret_access_key = awsCreds.secretAccessKey
      }

      const resp = await submitAnalysis(params)
      setAnalysisId(resp.analysis_id)

      const mode = githubConnected ? 'github' : files.some(f => /\.(png|jpg|jpeg|webp)$/i.test(f.name)) ? 'diagram' : 'iac'
      addRunRecord({
        analysisId: resp.analysis_id,
        mode,
        label: githubConnected ? githubRepo : files.map(f => f.name).join(', '),
        createdAt: new Date().toISOString(),
        status: 'running',
      })
      navigate(`/run/${resp.analysis_id}`)
    } catch (err) {
      setErrorMsg(err.message || 'Submission failed')
      setSubmitting(false)
    }
  }

  return (
    <div style={{ minHeight: '100dvh', background: '#0A0A0A' }}>
      {/* Top bar */}
      <header style={{
        position: 'fixed', top: 0, left: 0, right: 0, height: 52,
        background: '#0A0A0A', borderBottom: '1px solid #1A1A1A',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px', zIndex: 50,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 28, height: 28, border: '1px solid #2A2A2A', borderRadius: 8,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600, color: '#F5F5F5' }}>WA</span>
          </div>
          <span style={{ fontSize: 14, fontWeight: 500, color: '#F5F5F5', letterSpacing: '-0.01em' }}>WARA</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 12, color: '#52525B' }}>Well-Architected Review Agent</span>
        </div>
      </header>

      {/* Content */}
      <div style={{ maxWidth: 780, margin: '0 auto', paddingTop: '13vh', paddingLeft: 24, paddingRight: 24, paddingBottom: 60 }}>

        {/* Hero */}
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <p style={{ fontSize: 10, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.12em', color: '#52525B', margin: 0 }}>
            Infrastructure Intelligence
          </p>
          <h1 style={{ fontSize: 30, fontWeight: 500, letterSpacing: '-0.03em', lineHeight: 1.2, color: '#F5F5F5', margin: '6px 0 0' }}>
            Connect your stack
          </h1>
          <p style={{ fontSize: 14, color: '#71717A', maxWidth: 420, margin: '10px auto 0', lineHeight: 1.6 }}>
            Link your GitHub repository and AWS account to begin automated infrastructure analysis.
          </p>
        </div>

        {/* Two-card grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>

          {/* GitHub card */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <GithubIcon />
                <span style={{ fontSize: 15, fontWeight: 500, color: '#F5F5F5' }}>GitHub</span>
              </div>
              <span style={{
                fontSize: 11, padding: '3px 10px', borderRadius: 999,
                border: `1px solid ${githubConnected ? 'rgba(16,185,129,0.25)' : '#2A2A2A'}`,
                background: githubConnected ? 'rgba(16,185,129,0.08)' : 'transparent',
                color: githubConnected ? '#10b981' : '#52525B',
                fontWeight: 500,
              }}>
                {githubConnected ? 'Connected' : 'Not connected'}
              </span>
            </div>

            <p style={{ fontSize: 13, color: '#71717A', lineHeight: 1.5, margin: 0 }}>
              Connect your repository to analyse code structure and dependencies.
            </p>

            {!githubConnected ? (
              <>
                <input
                  type="text"
                  placeholder="https://github.com/org/repo"
                  value={ghUrl}
                  onChange={e => setGhUrl(e.target.value)}
                  style={inputBase}
                  onFocus={e => e.currentTarget.style.borderColor = '#3F3F46'}
                  onBlur={e => e.currentTarget.style.borderColor = '#2A2A2A'}
                />
                <div style={{ position: 'relative' }}>
                  <input
                    type={showGhToken ? 'text' : 'password'}
                    placeholder="Personal Access Token"
                    value={ghToken}
                    onChange={e => setGhToken(e.target.value)}
                    style={{ ...inputBase, paddingRight: 36 }}
                    onFocus={e => e.currentTarget.style.borderColor = '#3F3F46'}
                    onBlur={e => e.currentTarget.style.borderColor = '#2A2A2A'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowGhToken(v => !v)}
                    style={{
                      position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                      background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                      color: '#52525B', display: 'flex', alignItems: 'center',
                    }}
                  >
                    <EyeIcon visible={showGhToken} />
                  </button>
                </div>
                <button
                  onClick={handleConnectGithub}
                  disabled={!ghUrl.trim()}
                  style={{
                    width: '100%', padding: '11px 18px', border: 'none', borderRadius: 10,
                    background: ghUrl.trim() ? '#F5F5F5' : '#1F1F1F',
                    color: ghUrl.trim() ? '#0A0A0A' : '#52525B',
                    fontSize: 14, fontWeight: 500, cursor: ghUrl.trim() ? 'pointer' : 'not-allowed',
                    transition: 'all 150ms ease',
                  }}
                >
                  Connect GitHub
                </button>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{
                  padding: '10px 14px', borderRadius: 8, background: '#1A1A1A',
                  fontFamily: 'var(--font-mono)', fontSize: 12, color: '#A1A1AA',
                  wordBreak: 'break-all',
                }}>
                  {githubRepo}
                </div>
                <button
                  onClick={handleDisconnectGithub}
                  style={{
                    width: '100%', padding: '9px 18px', border: '1px solid #2A2A2A', borderRadius: 10,
                    background: 'transparent', color: '#71717A', fontSize: 13, cursor: 'pointer',
                    transition: 'all 150ms ease',
                  }}
                >
                  Disconnect
                </button>
              </div>
            )}
          </div>

          {/* AWS card */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  width: 22, height: 22, borderRadius: 4, background: '#1F1F1F', border: '1px solid #2A2A2A',
                  fontSize: 9, fontWeight: 700, color: '#F5F5F5', letterSpacing: '0.02em',
                  fontFamily: 'var(--font-mono)',
                }}>
                  AWS
                </span>
                <span style={{ fontSize: 15, fontWeight: 500, color: '#F5F5F5' }}>Amazon Web Services</span>
              </div>
              <span style={{
                fontSize: 11, padding: '3px 10px', borderRadius: 999,
                border: `1px solid ${awsConnected ? 'rgba(16,185,129,0.25)' : '#2A2A2A'}`,
                background: awsConnected ? 'rgba(16,185,129,0.08)' : 'transparent',
                color: awsConnected ? '#10b981' : '#52525B',
                fontWeight: 500,
              }}>
                {awsConnected ? 'Connected' : 'Not connected'}
              </span>
            </div>

            <p style={{ fontSize: 13, color: '#71717A', lineHeight: 1.5, margin: 0 }}>
              Provide IAM credentials to read CloudWatch and Cost Explorer data.
            </p>

            {!awsConnected ? (
              <>
                <input
                  type="text"
                  placeholder="Access Key ID"
                  value={awsKeyId}
                  onChange={e => setAwsKeyId(e.target.value)}
                  style={inputBase}
                  onFocus={e => e.currentTarget.style.borderColor = '#3F3F46'}
                  onBlur={e => e.currentTarget.style.borderColor = '#2A2A2A'}
                />
                <div style={{ position: 'relative' }}>
                  <input
                    type={showAwsSecret ? 'text' : 'password'}
                    placeholder="Secret Access Key"
                    value={awsSecret}
                    onChange={e => setAwsSecret(e.target.value)}
                    style={{ ...inputBase, paddingRight: 36 }}
                    onFocus={e => e.currentTarget.style.borderColor = '#3F3F46'}
                    onBlur={e => e.currentTarget.style.borderColor = '#2A2A2A'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAwsSecret(v => !v)}
                    style={{
                      position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                      background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                      color: '#52525B', display: 'flex', alignItems: 'center',
                    }}
                  >
                    <EyeIcon visible={showAwsSecret} />
                  </button>
                </div>
                <button
                  onClick={handleConnectAws}
                  disabled={!awsKeyId.trim() || !awsSecret.trim()}
                  style={{
                    width: '100%', padding: '11px 18px', border: 'none', borderRadius: 10,
                    background: awsKeyId.trim() && awsSecret.trim() ? '#F5F5F5' : '#1F1F1F',
                    color: awsKeyId.trim() && awsSecret.trim() ? '#0A0A0A' : '#52525B',
                    fontSize: 14, fontWeight: 500,
                    cursor: awsKeyId.trim() && awsSecret.trim() ? 'pointer' : 'not-allowed',
                    transition: 'all 150ms ease',
                  }}
                >
                  Connect AWS
                </button>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{
                  padding: '10px 14px', borderRadius: 8, background: '#1A1A1A',
                  fontFamily: 'var(--font-mono)', fontSize: 12, color: '#A1A1AA',
                }}>
                  {awsKeyId.slice(0, 4)}{'*'.repeat(12)}{awsKeyId.slice(-4)}
                </div>
                <button
                  onClick={handleDisconnectAws}
                  style={{
                    width: '100%', padding: '9px 18px', border: '1px solid #2A2A2A', borderRadius: 10,
                    background: 'transparent', color: '#71717A', fontSize: 13, cursor: 'pointer',
                    transition: 'all 150ms ease',
                  }}
                >
                  Disconnect
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Upload files (expandable) */}
        <div style={{
          background: '#111111', border: '1px solid #1F1F1F', borderRadius: 14,
          marginBottom: 16, overflow: 'hidden',
        }}>
          <button
            onClick={() => setShowUpload(v => !v)}
            style={{
              width: '100%', padding: '14px 22px', border: 'none', background: 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              cursor: 'pointer', color: '#71717A', fontSize: 13, fontWeight: 500,
            }}
          >
            <span>Or upload files directly (Terraform, diagrams)</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              style={{ transform: showUpload ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 200ms ease' }}>
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {showUpload && (
            <div style={{ padding: '0 22px 20px' }}>
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={e => { e.preventDefault(); setDragActive(true) }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                style={{
                  border: `2px dashed ${dragActive ? '#10b981' : '#2A2A2A'}`,
                  borderRadius: 10, padding: '22px 16px', textAlign: 'center',
                  cursor: 'pointer', transition: 'border-color 200ms ease',
                  background: dragActive ? 'rgba(16,185,129,0.04)' : 'transparent',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}><UploadIcon /></div>
                <p style={{ fontSize: 13, color: '#A1A1AA', margin: 0 }}>Drop files here or click to browse</p>
                <p style={{ fontSize: 11, color: '#52525B', margin: '3px 0 0' }}>.tf, .tfvars, .yaml, .json, .png, .jpg</p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept={`${IAC_ACCEPT},${DIAGRAM_ACCEPT}`}
                multiple
                style={{ display: 'none' }}
                onChange={e => { if (e.target.files?.length) handleFiles(e.target.files); e.target.value = '' }}
              />
              {files.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                  {files.map(f => <FilePill key={f.name} name={f.name} onRemove={() => setFiles(prev => prev.filter(x => x.name !== f.name))} />)}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Error */}
        {errorMsg && (
          <div style={{
            marginBottom: 12, padding: '10px 14px', borderRadius: 10,
            background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.2)',
            fontSize: 13, color: '#ef4444',
          }}>
            {errorMsg}
          </div>
        )}

        {/* Run analysis button */}
        <button
          onClick={handleSubmit}
          disabled={!canSubmit || submitting}
          style={{
            width: '100%', padding: '14px 18px', border: 'none', borderRadius: 13,
            background: canSubmit ? '#F5F5F5' : '#1F1F1F',
            color: canSubmit ? '#0A0A0A' : '#52525B',
            fontSize: 15, fontWeight: canSubmit ? 500 : 400,
            cursor: canSubmit && !submitting ? 'pointer' : 'not-allowed',
            opacity: canSubmit ? 1 : 0.5,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            transition: 'all 300ms ease', minHeight: 53,
          }}
          onMouseEnter={e => { if (canSubmit && !submitting) e.currentTarget.style.background = '#E4E4E7' }}
          onMouseLeave={e => { if (canSubmit && !submitting) e.currentTarget.style.background = '#F5F5F5' }}
        >
          {submitting
            ? <><Spinner />Analysing...</>
            : 'Run analysis \u2192'
          }
        </button>

        {/* Footer note */}
        <div style={{ marginTop: 16, textAlign: 'center' }}>
          <p style={{ fontSize: 12, color: '#3F3F46', margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            Your credentials are never stored. Analysis runs locally.
          </p>
        </div>

        {/* Preflight badges */}
        {preflight && (
          <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
            {Object.entries(preflight.tools || {}).map(([k, v]) => (
              <span key={`t-${k}`} style={{
                fontSize: 11, padding: '3px 10px', borderRadius: 999,
                border: `1px solid ${v ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)'}`,
                background: v ? 'rgba(16,185,129,0.06)' : 'rgba(239,68,68,0.06)',
                color: v ? '#10b981' : '#ef4444',
                fontFamily: 'var(--font-mono, JetBrains Mono, monospace)',
              }}>
                {k} {v ? '\u2713' : '\u2717'}
              </span>
            ))}
            {Object.entries(preflight.keys || {}).map(([k, v]) => (
              <span key={`k-${k}`} style={{
                fontSize: 11, padding: '3px 10px', borderRadius: 999,
                border: `1px solid ${v ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)'}`,
                background: v ? 'rgba(16,185,129,0.06)' : 'rgba(239,68,68,0.06)',
                color: v ? '#10b981' : '#ef4444',
                fontFamily: 'var(--font-mono, JetBrains Mono, monospace)',
              }}>
                {k} {v ? '\u2713' : '\u2717'}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
