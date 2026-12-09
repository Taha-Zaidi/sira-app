import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { HiXMark } from 'react-icons/hi2'
import { cn } from '../../utils/cn'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

// Esc se band, focus andar qaid, body scroll lock, band hone par focus wapas
function useOverlay(open, onClose, panelRef) {
  // onClose aksar har render par naya function hota hai (inline arrow). Agar effect us par
  // depend kare to har keystroke par effect dobara chalta hai aur focus pehli field par
  // kood jata hai. Isliye latest onClose ref mein rakhte hain aur effect sirf `open` par chalta hai.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return undefined
    const previous = document.activeElement
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'

    const t = setTimeout(() => {
      const panel = panelRef.current
      if (!panel) return
      // User pehle hi panel ke andar kisi field par ho to focus mat chheeno
      if (panel !== document.activeElement && panel.contains(document.activeElement)) return
      const first = panel.querySelector('[data-autofocus]') || panel.querySelector(FOCUSABLE)
      ;(first || panel).focus()
    }, 30)

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onCloseRef.current?.()
      }
      if (e.key === 'Tab' && panelRef.current) {
        const nodes = [...panelRef.current.querySelectorAll(FOCUSABLE)]
        if (!nodes.length) return
        const first = nodes[0]
        const last = nodes[nodes.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [open, panelRef])
}

function Header({ id, title, description, onClose }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <h2 id={id} className="text-[16px] font-semibold">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-[13px] text-ink-muted">{description}</p>}
      </div>
      <button type="button" className="btn btn-ghost btn-icon btn-sm -mr-2" onClick={onClose} aria-label="Close">
        <HiXMark className="text-lg" aria-hidden />
      </button>
    </div>
  )
}

// Daayen se khulne wala panel (video ka "Create Investigation" / "Profile")
export function Drawer({ open, onClose, title, description, children, footer, size = 'md' }) {
  const ref = useRef(null)
  const id = useId()
  useOverlay(open, onClose, ref)
  if (!open) return null
  const width = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl' }[size]

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/60 animate-fade-in" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        className={cn('absolute inset-y-0 right-0 flex w-full flex-col border-l border-line bg-panel shadow-pop animate-slide-in outline-none', width)}
      >
        <Header id={id} title={title} description={description} onClose={onClose} />
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  const ref = useRef(null)
  const id = useId()
  useOverlay(open, onClose, ref)
  if (!open) return null
  const width = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' }[size]

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-end p-0 sm:place-items-center sm:p-4">
      <div className="absolute inset-0 bg-black/60 animate-fade-in" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        className={cn('relative flex max-h-[92vh] w-full flex-col rounded-t-xl border border-line bg-panel shadow-pop animate-fade-in outline-none sm:rounded-xl', width)}
      >
        <Header id={id} title={title} description={description} onClose={onClose} />
        <div className="overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

// "Are you sure?" ke liye chhota modal
export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger, loading }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={cn('btn', danger ? 'btn-danger' : 'btn-primary')} onClick={onConfirm} disabled={loading}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-[13.5px] text-ink-muted">{message}</p>
    </Modal>
  )
}
