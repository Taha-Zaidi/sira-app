import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { clearAuthSession, getAuthToken, getStoredUser, setAuthSession } from '../api/client'
import { authApi } from '../api/endpoints'
import { defaultRouteFor } from '../constant/roles'
import { fallbackFeatures } from '../constant/features'

// Server se aaye user par hamesha features hon (na aayein to role ke defaults)
const withFeatures = (profile) => (profile ? { ...profile, features: profile.features || fallbackFeatures(profile.role) } : profile)

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => withFeatures(getStoredUser()))
  const [token, setToken] = useState(() => getAuthToken())
  const [loading, setLoading] = useState(() => Boolean(getAuthToken()))

  // App khulte hi token check: expire / deactivate ho chuka ho to login par
  useEffect(() => {
    if (!getAuthToken()) {
      setLoading(false)
      return undefined
    }
    const controller = new AbortController()
    authApi
      .me(controller.signal)
      .then((profile) => {
        if (!profile) return
        // Purane user par merge: agar server ne koi field nahi bheji to role/naam na khoye
        const next = withFeatures({ ...getStoredUser(), ...profile })
        setUser(next)
        setAuthSession(getAuthToken(), next)
      })
      .catch((err) => {
        if (err?.isAbort) return
        // Server band ho to session mat mitao (sirf 401 par)
        if (err?.statusCode === 401) {
          clearAuthSession()
          setToken(null)
          setUser(null)
        }
      })
      .finally(() => !controller.signal.aborted && setLoading(false))
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const onUnauthorized = () => {
      setToken(null)
      setUser(null)
    }
    window.addEventListener('sira:unauthorized', onUnauthorized)
    return () => window.removeEventListener('sira:unauthorized', onUnauthorized)
  }, [])

  const login = useCallback(async (email, password) => {
    const data = await authApi.login(String(email || '').trim(), String(password || ''))
    if (!data?.token || !data?.user) throw new Error('Unexpected login response from the server')
    const next = withFeatures(data.user)
    setAuthSession(data.token, next)
    setToken(data.token)
    setUser(next)
    return { user: next, redirectTo: defaultRouteFor(next.role) }
  }, [])

  const logout = useCallback(() => {
    clearAuthSession()
    setToken(null)
    setUser(null)
  }, [])

  // Profile badalne ke baad (naam) header foran update ho
  const updateUser = useCallback((patch) => {
    setUser((u) => {
      const next = { ...u, ...patch }
      setAuthSession(null, next)
      return next
    })
  }, [])

  // can('cases.report') -> boolean. Naye features login/reload par /api/auth/me se aate hain.
  const features = useMemo(() => (user ? user.features || fallbackFeatures(user.role) : []), [user])
  const can = useCallback((feature) => !feature || features.includes(feature), [features])

  const value = useMemo(
    () => ({ user, token, loading, isAuthenticated: Boolean(token && user), login, logout, updateUser, features, can }),
    [user, token, loading, login, logout, updateUser, features, can]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
