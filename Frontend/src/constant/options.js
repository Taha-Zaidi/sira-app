// Dropdowns / badges ke liye ek hi jagah. Backend ki lists GET /api/tickets/meta se bhi milti hain.
export const SEVERITIES = ['Critical', 'High', 'Medium', 'Low']
export const STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed']
export const STAGES = [
  { value: 'investigation', label: 'Investigation' },
  { value: 'incident', label: 'Incident' },
]
export const CATEGORIES = [
  'Malware', 'Phishing', 'Intrusion', 'Brute Force', 'Policy Violation',
  'Vulnerability', 'Data Leak', 'Threat Intel', 'Other',
]
export const SOURCES = [
  { value: 'wazuh', label: 'Wazuh' },
  { value: 'manual', label: 'Manual' },
  { value: 'threat_intel', label: 'Threat intel' },
]

// Severity -> CSS token (rang sirf index.css mein define hain)
export const SEVERITY_TONE = {
  Critical: 'var(--color-sev-critical)',
  High: 'var(--color-sev-high)',
  Medium: 'var(--color-sev-medium)',
  Low: 'var(--color-sev-low)',
}

export const STATUS_TONE = {
  Open: 'var(--color-brand)',
  'In Progress': 'var(--color-sev-medium)',
  Resolved: 'var(--color-ok)',
  Closed: 'var(--color-ink-faint)',
}

export const VERDICT_TONE = {
  malicious: 'var(--color-sev-critical)',
  suspicious: 'var(--color-sev-high)',
  harmless: 'var(--color-ok)',
  clean: 'var(--color-ok)',
  unknown: 'var(--color-ink-faint)',
  private: 'var(--color-ink-faint)',
  pending: 'var(--color-brand)',
}

// Wazuh rule level -> severity (backend ke mapSeverity jaisa)
export function levelToSeverity(level) {
  const n = Number(level) || 0
  if (n >= 12) return 'Critical'
  if (n >= 9) return 'High'
  if (n >= 6) return 'Medium'
  return 'Low'
}

export const PAGE_SIZES = [10, 20, 50, 100]

/**
 * Case ka risk score (0-100): severity se shuru, phir alerts ki tadaad,
 * threat intel ka natija aur incident hone se badhta hai. Sirf triage ke liye andaza.
 */
export function riskScore(t) {
  if (!t) return 0
  const base = { Low: 15, Medium: 40, High: 65, Critical: 85 }[t.severity] ?? 30
  const volume = Math.min(10, Math.log2(Math.max(1, t.alertCount || 1)) * 2.5)
  const verdicts = (t.enrichment || []).map((e) => e.verdict).concat(t.intel?.verdict || [])
  const intel = verdicts.includes('malicious') ? 12 : verdicts.includes('suspicious') ? 6 : 0
  const stage = t.stage === 'incident' ? 5 : 0
  const done = ['Resolved', 'Closed'].includes(t.status) ? 0.5 : 1
  return Math.round(Math.min(100, (base + volume + intel + stage) * done))
}
