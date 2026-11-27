const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

async function requestJson(path, options) {
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, options)
  } catch {
    throw new Error(`Could not reach the DocuMind API at ${API_BASE_URL}. Check that the backend is running.`)
  }

  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = typeof payload.detail === 'string' ? payload.detail : `Request failed (${response.status}).`
    throw new Error(detail)
  }
  return payload
}

export function uploadPdf(file) {
  const body = new FormData()
  body.append('file', file)
  return requestJson('/documents/upload', { method: 'POST', body })
}

export function askQuestion(question, mode, documentId) {
  return requestJson('/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, mode, document_id: documentId || null }),
  })
}

export { API_BASE_URL }
