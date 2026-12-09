import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { API_BASE_URL, apiRequest, clearAuthSession, getAuthToken } from '../api/client'
import { readSSE } from '../utils/sse.js'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

const NotificationContext = createContext(null)

const SOUND_KEY = 'sira_soc_notif_sound'
const MAX_ITEMS = 100

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Chhoti si beep (koi audio file nahi chahiye). Browser block kare to chup-chaap ignore.
function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.36)
    osc.onended = () => ctx.close()
  } catch {
    /* ignore */
  }
}

export function NotificationProvider({ children }) {
  const { isAuthenticated, user } = useAuth()
  const { addToast } = useToast()
  const navigate = useNavigate()

  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [connected, setConnected] = useState(false)
  const [soundOn, setSoundOn] = useState(() => localStorage.getItem(SOUND_KEY) !== 'off')
  const [desktopPermission, setDesktopPermission] = useState(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  )

  const itemsRef = useRef(items)
  const soundRef = useRef(soundOn)
  const navigateRef = useRef(navigate)
  useEffect(() => { itemsRef.current = items }, [items])
  useEffect(() => { soundRef.current = soundOn }, [soundOn])
  // navigate ka function route badalne par badal jata hai; ref se stream ko dobara connect hone se bachate hain
  useEffect(() => { navigateRef.current = navigate }, [navigate])

  const userId = user?.id || user?._id

  const loadInitial = useCallback(async () => {
    try {
      const res = await apiRequest('/api/notifications', { params: { limit: 30 } })
      setItems(res?.data?.notifications || [])
      setUnreadCount(res?.data?.unreadCount || 0)
    } catch {
      // bell ki wajah se layout kharab nahi hona chahiye
    }
  }, [])

  // Live stream: login ke baad connect, logout par band, toot jaye to backoff ke sath reconnect
  useEffect(() => {
    if (!isAuthenticated) {
      setItems([])
      setUnreadCount(0)
      setConnected(false)
      return undefined
    }

    let cancelled = false
    let controller = null

    const handleEvent = ({ event, data }) => {
      if (event !== 'notification') return
      let n
      try {
        n = JSON.parse(data)
      } catch {
        return
      }

      setItems((prev) => [n, ...prev.filter((x) => x._id !== n._id)].slice(0, MAX_ITEMS))
      setUnreadCount((c) => c + 1)

      const urgent = n.severity === 'Critical' || n.severity === 'High'
      addToast(`${n.title} — ${n.message}`, urgent ? 'error' : 'info', 6000)
      if (soundRef.current) beep()

      if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          const desktop = new Notification(n.title, { body: n.message, tag: n._id })
          desktop.onclick = () => {
            window.focus()
            if (n.link) navigateRef.current(n.link)
            desktop.close()
          }
        } catch {
          /* ignore */
        }
      }
    }

    const run = async () => {
      await loadInitial()
      let attempt = 0

      while (!cancelled) {
        controller = new AbortController()
        try {
          const token = getAuthToken()
          if (!token) return

          const res = await fetch(`${API_BASE_URL}/api/notifications/stream`, {
            headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
            signal: controller.signal,
          })

          if (res.status === 401) {
            clearAuthSession()
            window.dispatchEvent(new CustomEvent('sira:unauthorized'))
            return
          }
          if (!res.ok || !res.body) throw new Error(`stream ${res.status}`)
          if (cancelled) return

          setConnected(true)
          attempt = 0
          await readSSE(res.body, handleEvent)
        } catch {
          if (cancelled) return
        }

        if (cancelled) return
        setConnected(false)
        await sleep(Math.min(30000, 1000 * 2 ** attempt))
        attempt += 1
        if (cancelled) return
        await loadInitial() // disconnect ke dauran jo miss hua wo wapas sync
      }
    }

    run()

    return () => {
      cancelled = true
      controller?.abort()
      setConnected(false)
    }
  }, [isAuthenticated, userId, loadInitial, addToast])

  // Browser tab title mein unread count: "(3) SIRA SOC"
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, '')
    document.title = unreadCount > 0 ? `(${unreadCount}) ${base}` : base
    return () => {
      document.title = base
    }
  }, [unreadCount])

  const markRead = useCallback(async (id) => {
    const target = itemsRef.current.find((n) => n._id === id)
    if (!target || target.read) return
    setItems((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)))
    setUnreadCount((c) => Math.max(0, c - 1))
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' })
    } catch {
      loadInitial()
    }
  }, [loadInitial])

  const markAllRead = useCallback(async () => {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' })
    } catch {
      loadInitial()
    }
  }, [loadInitial])

  const toggleSound = useCallback(() => {
    setSoundOn((on) => {
      const next = !on
      localStorage.setItem(SOUND_KEY, next ? 'on' : 'off')
      if (next) beep() // sunai de ke on hua ya nahi
      return next
    })
  }, [])

  const requestDesktopPermission = useCallback(async () => {
    if (typeof Notification === 'undefined') return
    try {
      setDesktopPermission(await Notification.requestPermission())
    } catch {
      /* ignore */
    }
  }, [])

  const value = useMemo(
    () => ({
      items, unreadCount, connected, soundOn, desktopPermission,
      markRead, markAllRead, toggleSound, requestDesktopPermission, refresh: loadInitial,
    }),
    [items, unreadCount, connected, soundOn, desktopPermission, markRead, markAllRead, toggleSound, requestDesktopPermission, loadInitial]
  )

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
}

export function useNotifications() {
  const ctx = useContext(NotificationContext)
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider')
  return ctx
}
