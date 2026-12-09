export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '')

const TOKEN_KEY = 'sira_soc_token'
const USER_KEY = 'sira_soc_user'

// localStorage kuch browsers (private mode) mein throw karta hai: app nahi tootni chahiye
const store = {
  get: (k) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } },
  remove: (k) => { try { localStorage.removeItem(k) } catch { /* ignore */ } },
}

export const getAuthToken = () => store.get(TOKEN_KEY)

export function getStoredUser() {
  const raw = store.get(USER_KEY)
  if (!raw) return null
  try { return JSON.parse(raw) } catch { return null }
}

export function setAuthSession(token, user) {
  if (token) store.set(TOKEN_KEY, token)
  if (user) store.set(USER_KEY, JSON.stringify(user))
}

export function clearAuthSession() {
  store.remove(TOKEN_KEY)
  store.remove(USER_KEY)
}

function buildQueryString(params = {}) {
  const sp = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') sp.set(key, String(value).trim())
  })
  const qs = sp.toString()
  return qs ? `?${qs}` : ''
}

/**
 * Backend se baat karne ka ek hi rasta. JSON payload wapas deta hai,
 * ya responseType: 'blob' par { blob, filename } (CSV / PDF / Word export ke liye).
 */
export async function apiRequest(endpoint, { method = 'GET', body, params, headers = {}, signal, responseType = 'json' } = {}) {
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
  const url = `${API_BASE_URL}${path}${buildQueryString(params)}`
  const token = getAuthToken()

  const finalHeaders = { Accept: responseType === 'blob' ? '*/*' : 'application/json', ...headers }
  if (body !== undefined && !(body instanceof FormData)) finalHeaders['Content-Type'] = 'application/json'
  if (token) finalHeaders.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(url, {
      method,
      headers: finalHeaders,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      signal,
    })
  } catch (networkError) {
    const err = new Error(
      networkError?.name === 'AbortError' ? 'Request cancelled' : 'Cannot reach the SOC server. Check that the backend is running.'
    )
    err.statusCode = 0
    err.isAbort = networkError?.name === 'AbortError'
    err.isNetworkError = !err.isAbort
    throw err
  }

  if (response.ok && responseType === 'blob') {
    const disposition = response.headers.get('content-disposition') || ''
    const type = response.headers.get('Content-Type') || ''
    const ext = type.includes('pdf') ? 'pdf' : type.includes('wordprocessingml') ? 'docx' : 'csv'
    const filename = /filename="?([^";]+)"?/i.exec(disposition)?.[1] || `export.${ext}`
    return { blob: await response.blob(), filename }
  }

  const payload = await response.json().catch(() => null)

  if (!response.ok) {
    if (response.status === 401 && token) {
      clearAuthSession()
      window.dispatchEvent(new CustomEvent('sira:unauthorized'))
    }
    const err = new Error(payload?.message || `Request failed with status ${response.status}`)
    err.statusCode = response.status
    err.errors = Array.isArray(payload?.errors) ? payload.errors : []
    err.payload = payload
    throw err
  }

  return payload
}
