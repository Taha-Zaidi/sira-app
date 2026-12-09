import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HiOutlineBell, HiOutlineBellSlash } from 'react-icons/hi2'
import { useNotifications } from '../../context/NotificationContext'
import { useDismiss } from '../../hooks/useDismiss'
import { SEVERITY_TONE } from '../../constant/options'
import { timeAgo } from '../../utils/format'
import { cn } from '../../utils/cn'
import { IconButton } from '../ui'

export function NotificationBell() {
  const { items, unreadCount, connected, markRead, markAllRead } = useNotifications()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, close, open)

  const openItem = (n) => {
    markRead(n._id)
    setOpen(false)
    if (n.link) navigate(n.link)
  }

  return (
    <div ref={ref} className="relative">
      <IconButton
        icon={HiOutlineBell}
        label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        badge={unreadCount ? (unreadCount > 99 ? '99+' : unreadCount) : null}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      />
      {open && (
        <div className="fixed inset-x-2 top-14 z-50 mt-1 overflow-hidden rounded-xl border border-line bg-panel shadow-pop animate-fade-in sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:w-[380px]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <p className="font-semibold">Notifications</p>
              <p className="flex items-center gap-1.5 text-[12px] text-ink-faint">
                <span className={cn('dot', connected ? 'bg-ok' : 'bg-ink-faint')} aria-hidden />
                {connected ? 'Live' : 'Reconnecting…'}
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={markAllRead} disabled={!unreadCount}>
              Mark all as read
            </button>
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {items.length === 0 && (
              <li className="flex flex-col items-center gap-2 px-4 py-10 text-center text-[13px] text-ink-faint">
                <HiOutlineBellSlash className="text-2xl" aria-hidden />
                You're all caught up.
              </li>
            )}
            {items.map((n) => (
              <li key={n._id}>
                <button
                  type="button"
                  onClick={() => openItem(n)}
                  className={cn('flex w-full gap-3 border-b border-line/60 px-4 py-3 text-left hover:bg-tile', !n.read && 'bg-brand/[0.05]')}
                >
                  <span className="dot mt-1.5" style={{ background: SEVERITY_TONE[n.severity] || 'var(--color-brand)' }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-[13px]', n.read ? 'text-ink-muted' : 'font-medium text-ink')}>{n.title}</span>
                    {n.message && <span className="mt-0.5 line-clamp-2 block text-[12.5px] text-ink-muted">{n.message}</span>}
                    <span className="mt-1 block text-[11.5px] text-ink-faint">{timeAgo(n.createdAt)}</span>
                  </span>
                  {!n.read && <span className="sr-only">Unread</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
