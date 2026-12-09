import { apiRequest } from './client'

// Saare backend endpoints ek jagah: pages mein URL strings bikhri hui nahi hoti.
// Har function `data` hissa wapas karta hai (apiResponse ka .data).
const get = (url, params, signal) => apiRequest(url, { params, signal }).then((r) => r?.data)
const send = (method, url, body) => apiRequest(url, { method, body }).then((r) => r?.data)
// Browser ka timezone (report ki dates isi mein likhi jaati hain)
const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone
// File download (CSV / PDF / Word). PDF aur Word par SIRA letterhead backend lagata hai.
// Returns { blob, filename }.
const download = (url, params, format) =>
  apiRequest(url, { params: { ...params, format, tz: tz() }, responseType: 'blob' })

export const authApi = {
  login: (email, password) => send('POST', '/api/auth/login', { email, password }),
  me: (signal) => get('/api/auth/me', undefined, signal),
  updateProfile: (body) => send('PATCH', '/api/auth/me', body),
  changePassword: (body) => send('PATCH', '/api/auth/change-password', body),
  listUsers: (signal) => get('/api/auth/users', undefined, signal),
  createUser: (body) => send('POST', '/api/auth/users', body),
  setUserStatus: (id, isActive) => send('PATCH', `/api/auth/users/${id}/status`, { isActive }),
}

export const ticketsApi = {
  list: (params, signal) => get('/api/tickets', params, signal),
  get: (id, signal) => get(`/api/tickets/${id}`, undefined, signal),
  create: (body) => send('POST', '/api/tickets', body),
  update: (id, body) => send('PATCH', `/api/tickets/${id}`, body),
  setStatus: (id, body) => send('PATCH', `/api/tickets/${id}/status`, body),
  setStage: (id, stage) => send('PATCH', `/api/tickets/${id}/stage`, { stage }),
  assign: (id, userId) => send('PATCH', `/api/tickets/${id}/assign`, { userId }),
  comment: (id, message) => send('POST', `/api/tickets/${id}/comments`, { message }),
  alerts: (id, signal) => get(`/api/tickets/${id}/alerts`, { limit: 20 }, signal),
  enrich: (id) => send('POST', `/api/tickets/${id}/enrich`),
  bulkStatus: (ids, status) => send('PATCH', '/api/tickets/bulk/status', { ids, status }),
  exportCases: (params, format = 'csv') => download('/api/tickets/export', params, format),
}

export const alertsApi = {
  list: (params, signal) => get('/api/alerts', params, signal),
  get: (id, signal) => get(`/api/alerts/${id}`, undefined, signal),
  createTicket: (id, body) => send('POST', `/api/alerts/${id}/create-ticket`, body),
  createTicketFromMany: (body) => send('POST', '/api/alerts/create-ticket', body),
  exportList: (params, format = 'csv') => download('/api/alerts/export', params, format),
  exportSelected: (ids, format = 'pdf') => download('/api/alerts/export', { ids: ids.join(',') }, format),
  exportOne: (id, format = 'pdf') => download(`/api/alerts/${id}/export`, undefined, format),
}


export const statsApi = {
  dashboard: (params, signal) => get('/api/stats/dashboard', params, signal),
  monthly: (type, months = 12, signal) => get('/api/stats/monthly', { type, months, tz: tz() }, signal),
  report: (days, signal) => get('/api/stats/report', { days }, signal),
  exportReport: (days, format = 'pdf') => download('/api/stats/report/export', { days }, format),
  overview: (signal) => get('/api/stats/overview', undefined, signal),
}

// Client report: chune hue cases se written report (drawer + PDF/Word/CSV download)
export const reportsApi = {
  draft: (ids) => send('POST', '/api/reports/draft', { ids }),
  export: (report, format = 'pdf') => apiRequest('/api/reports/export', {
    method: 'POST',
    params: { format },
    body: { report, format, tz: tz() },
    responseType: 'blob',
  }),
}

// Roles and permissions (view: SuperAdmin/SOCLead, change: SuperAdmin)
export const permissionsApi = {
  list: (signal) => get('/api/permissions', undefined, signal),
  setRole: (role, overrides) => send('PUT', `/api/permissions/roles/${encodeURIComponent(role)}`, { overrides }),
}

export const intelApi = {
  status: (signal) => get('/api/threat-intel/status', undefined, signal),
  lookup: (indicator, refresh = false) => send('POST', '/api/threat-intel/lookup', { indicator, refresh }),
  createTicket: (body) => send('POST', '/api/threat-intel/tickets', body),
  enrichmentStatus: (signal) => get('/api/enrichment/status', undefined, signal),
}

export const auditApi = {
  list: (params, signal) => get('/api/audit-logs', params, signal),
  summary: (signal) => get('/api/audit-logs/summary', undefined, signal),
  exportCsv: (params) => apiRequest('/api/audit-logs/export', { params, responseType: 'blob' }),
}
