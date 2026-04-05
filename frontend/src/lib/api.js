import { mockArtifactCompleted, mockArtifactRunning, mockPreflightResponse } from './mockData.js'

const API_BASE = import.meta.env.VITE_API_BASE || ''
const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * POST /api/v1/analyze -- multipart form upload.
 * @param {{
 *   files?: File[],
 *   github_url?: string,
 *   github_token?: string,
 *   run_live_audit?: boolean,
 *   aws_access_key_id?: string,
 *   aws_secret_access_key?: string,
 * }} params
 */
export async function submitAnalysis({
  files, github_url, github_token,
  run_live_audit, aws_access_key_id, aws_secret_access_key,
} = {}) {
  if (USE_MOCK) {
    await delay(400)
    return { analysis_id: 'mock-analysis-001', status: 'queued', message: 'Analysis started', poll_url: '/api/v1/artifacts/mock-analysis-001' }
  }

  const form = new FormData()
  if (files?.length) {
    for (const f of files) form.append('files', f)
  }
  if (github_url) form.append('github_url', github_url)
  if (github_token) form.append('github_token', github_token)
  if (run_live_audit) form.append('run_live_audit', 'true')
  if (aws_access_key_id) form.append('aws_access_key_id', aws_access_key_id)
  if (aws_secret_access_key) form.append('aws_secret_access_key', aws_secret_access_key)

  const res = await fetch(`${API_BASE}/api/v1/analyze`, { method: 'POST', body: form })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Analysis submission failed (${res.status}): ${text}`)
  }
  return res.json()
}

/**
 * GET /api/v1/artifacts/{analysisId} -- poll for status + full results.
 */
export async function pollArtifact(analysisId) {
  if (USE_MOCK) {
    await delay(600)
    if (Math.random() > 0.4) return mockArtifactCompleted
    return mockArtifactRunning
  }

  const res = await fetch(`${API_BASE}/api/v1/artifacts/${analysisId}`)
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Artifact poll failed (${res.status}): ${text}`)
  }
  return res.json()
}

/**
 * GET /api/v1/preflight -- tool & key availability.
 */
export async function getPreflight() {
  if (USE_MOCK) {
    await delay(200)
    return mockPreflightResponse
  }

  const res = await fetch(`${API_BASE}/api/v1/preflight`)
  if (!res.ok) throw new Error(`Preflight failed (${res.status})`)
  return res.json()
}
