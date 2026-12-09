import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { HiCheckCircle, HiXCircle, HiInformationCircle, HiXMark } from 'react-icons/hi2'
import { cn } from '../utils/cn'

const ToastContext = createContext(null)

const STYLE = {
  success: { icon: HiCheckCircle, tone: 'var(--color-ok)' },
  error: { icon: HiXCircle, tone: 'var(--color-danger)' },
  info: { icon: HiInformationCircle, tone: 'var(--color-brand)' },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef(new Map())

  const remove = useCallback((id) => {
    setToasts((t) => t.filter((x) => x.id !== id))
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
  }, [])

  const addToast = useCallback(
    (message, type = 'info', duration = 4000) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((t) => [...t.slice(-4), { id, message, type }])
      timers.current.set(id, setTimeout(() => remove(id), duration))
    },
    [remove]
  )

  const value = useMemo(() => ({ addToast }), [addToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-3 z-[60] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-4 sm:bottom-4">
        {toasts.map((t) => {
          const s = STYLE[t.type] || STYLE.info
          return (
            <div
              key={t.id}
              role={t.type === 'error' ? 'alert' : 'status'}
              className={cn('pointer-events-auto flex w-full items-start gap-3 rounded-lg border border-line bg-panel px-4 py-3 text-[13px] shadow-pop animate-fade-in sm:w-96')}
              style={{ borderLeft: `3px solid ${s.tone}` }}
            >
              <s.icon aria-hidden className="mt-0.5 shrink-0 text-[17px]" style={{ color: s.tone }} />
              <p className="min-w-0 flex-1 break-words">{t.message}</p>
              <button type="button" onClick={() => remove(t.id)} className="text-ink-faint hover:text-ink" aria-label="Dismiss">
                <HiXMark aria-hidden />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be inside ToastProvider')
  return ctx
}
