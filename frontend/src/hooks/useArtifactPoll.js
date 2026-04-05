import { useEffect, useRef, useState, useCallback } from 'react'
import { pollArtifact } from '../lib/api.js'

const POLL_INTERVAL_MS = 2500
const TERMINAL_STATES = ['completed', 'failed']
const MAX_CONSECUTIVE_ERRORS = 5

export function useArtifactPoll(analysisId) {
  const [data, setData] = useState(null)
  const [status, setStatus] = useState('queued')
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState(null)
  const [isPolling, setIsPolling] = useState(true)
  const timerRef = useRef(null)
  const mountedRef = useRef(true)
  const errorCountRef = useRef(0)

  const stopPolling = useCallback(() => {
    setIsPolling(false)
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    errorCountRef.current = 0
    if (!analysisId) return

    let cancelled = false

    async function tick() {
      try {
        const res = await pollArtifact(analysisId)
        if (cancelled || !mountedRef.current) return

        errorCountRef.current = 0
        setData(res)
        setStatus(res.status || 'running')
        setProgress(res.progress || null)
        setError(null)

        if (TERMINAL_STATES.includes(res.status)) {
          stopPolling()
          return
        }
      } catch (err) {
        if (cancelled || !mountedRef.current) return
        errorCountRef.current += 1
        setError(err.message || 'Poll error')

        if (errorCountRef.current >= MAX_CONSECUTIVE_ERRORS) {
          setStatus('failed')
          stopPolling()
          return
        }
      }

      if (!cancelled && mountedRef.current) {
        timerRef.current = setTimeout(tick, POLL_INTERVAL_MS)
      }
    }

    setIsPolling(true)
    tick()

    return () => {
      cancelled = true
      mountedRef.current = false
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [analysisId, stopPolling])

  return { data, status, progress, error, isPolling }
}
