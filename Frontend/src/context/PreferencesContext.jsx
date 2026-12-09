import { createContext, useCallback, useContext, useEffect, useMemo } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { PAGE_SIZES } from '../constant/options'

// App preferences: sirf is browser ke liye (localStorage). Server par kuch save nahi hota.
const STORAGE_KEY = 'sira.preferences'

export const THEME_OPTIONS = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
]
export const ALERT_COUNT_OPTIONS = PAGE_SIZES
export const ALERT_ORDER_OPTIONS = [
  { value: 'recent', label: 'Recent first' },
  { value: 'old', label: 'Oldest first' },
]

const DEFAULT_PREFERENCES = Object.freeze({ theme: 'dark', alertsPerPage: 20, alertOrder: 'recent' })
const THEME_COLORS = { dark: '#15171c', light: '#f3f4f7' }

// localStorage mein kuch bhi ho (purani/kharab value), UI hamesha valid values par chalti hai
function sanitize(raw) {
  const p = raw && typeof raw === 'object' ? raw : {}
  return {
    theme: THEME_OPTIONS.some((o) => o.value === p.theme) ? p.theme : DEFAULT_PREFERENCES.theme,
    alertsPerPage: ALERT_COUNT_OPTIONS.includes(p.alertsPerPage) ? p.alertsPerPage : DEFAULT_PREFERENCES.alertsPerPage,
    alertOrder: ALERT_ORDER_OPTIONS.some((o) => o.value === p.alertOrder) ? p.alertOrder : DEFAULT_PREFERENCES.alertOrder,
  }
}

const PreferencesContext = createContext(null)

export function PreferencesProvider({ children }) {
  const [stored, setStored] = useLocalStorage(STORAGE_KEY, DEFAULT_PREFERENCES)
  const prefs = useMemo(() => sanitize(stored), [stored])

  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[prefs.theme])
  }, [prefs.theme])

  const setPreference = useCallback((key, value) => setStored((prev) => sanitize({ ...sanitize(prev), [key]: value })), [setStored])
  const reset = useCallback(() => setStored(DEFAULT_PREFERENCES), [setStored])

  const value = useMemo(() => ({ ...prefs, setPreference, reset }), [prefs, setPreference, reset])
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePreferences must be used inside <PreferencesProvider>')
  return ctx
}
