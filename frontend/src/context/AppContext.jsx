import { createContext, useContext, useEffect, useState, useCallback } from 'react'

const AppContext = createContext(null)
const RUN_HISTORY_KEY = 'wara_run_history'

function readStoredHistory() {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(RUN_HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function AppProvider({ children }) {
  const [analysisId, setAnalysisId] = useState(null)
  const [artifactData, setArtifactData] = useState(null)
  const [githubConnected, setGithubConnected] = useState(false)
  const [githubRepo, setGithubRepo] = useState('')
  const [githubToken, setGithubToken] = useState('')
  const [awsConnected, setAwsConnected] = useState(false)
  const [awsCreds, setAwsCreds] = useState({ accessKeyId: '', secretAccessKey: '' })
  const [runHistory, setRunHistory] = useState(readStoredHistory)

  useEffect(() => {
    if (typeof window === 'undefined') return
    window.localStorage.setItem(RUN_HISTORY_KEY, JSON.stringify(runHistory))
  }, [runHistory])

  const addRunRecord = useCallback((record) => {
    setRunHistory(prev => {
      const next = [record, ...prev.filter(item => item.analysisId !== record.analysisId)]
      return next.slice(0, 25)
    })
  }, [])

  const updateRunRecord = useCallback((id, patch) => {
    setRunHistory(prev => prev.map(item => (
      item.analysisId === id ? { ...item, ...patch } : item
    )))
  }, [])

  return (
    <AppContext.Provider value={{
      analysisId, setAnalysisId,
      artifactData, setArtifactData,
      githubConnected, setGithubConnected,
      githubRepo, setGithubRepo,
      githubToken, setGithubToken,
      awsConnected, setAwsConnected,
      awsCreds, setAwsCreds,
      runHistory,
      addRunRecord,
      updateRunRecord,
    }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
