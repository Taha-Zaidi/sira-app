import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react'
import { HiChevronDown } from 'react-icons/hi2'
import { useDismiss } from '../../hooks/useDismiss'
import { cn } from '../../utils/cn'

/**
 * Dropdown menu ("Bulk actions ▾", "Export ▾", row ke "⋯").
 *   <Menu label="Export" items={[{ label: 'CSV', icon, onClick, disabled, danger }]} />
 *   trigger diya ho to woh button (render-prop: (props) => <IconButton {...props} />)
 */
export function Menu({ label, icon, items, variant = 'secondary', size, align = 'right', trigger, className, disabled }) {
  const [open, setOpen] = useState(false)
  const [side, setSide] = useState(align)
  const [up, setUp] = useState(false)
  const ref = useRef(null)
  const panelRef = useRef(null)

  // Panel screen se bahar nikle to doosri taraf khole: left/right (mobile par
  // left wala button) aur upar/neeche (drawer ke footer mein button).
  useLayoutEffect(() => {
    if (!open) {
      setSide(align)
      setUp(false)
      return
    }
    const rect = panelRef.current?.getBoundingClientRect()
    if (!rect) return
    if (rect.left < 8) setSide('left')
    else if (rect.right > window.innerWidth - 8) setSide('right')
    const trigger = ref.current?.getBoundingClientRect()
    if (rect.bottom > window.innerHeight - 8 && trigger && trigger.top > rect.height + 8) setUp(true)
  }, [open, align])
  const id = useId()
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, close, open)

  const triggerProps = {
    'aria-haspopup': 'menu',
    'aria-expanded': open,
    'aria-controls': id,
    disabled,
    onClick: () => setOpen((o) => !o),
  }
  const Icon = icon

  const onKeyDown = (e) => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const nodes = [...(ref.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [])]
    const i = nodes.indexOf(document.activeElement)
    const next = e.key === 'ArrowDown' ? nodes[(i + 1) % nodes.length] : nodes[(i - 1 + nodes.length) % nodes.length]
    next?.focus()
  }

  return (
    <div ref={ref} className={cn('relative inline-block', className)} onKeyDown={onKeyDown}>
      {trigger ? (
        trigger(triggerProps)
      ) : (
        <button type="button" className={cn('btn', `btn-${variant}`, size === 'sm' && 'btn-sm')} {...triggerProps}>
          {Icon && <Icon aria-hidden />}
          {label}
          <HiChevronDown aria-hidden className={cn('transition-transform', open && 'rotate-180')} />
        </button>
      )}
      {open && (
        <div
          id={id}
          ref={panelRef}
          role="menu"
          className={cn(
            'absolute z-40 min-w-48 overflow-hidden rounded-lg border border-line bg-panel py-1 shadow-pop animate-fade-in',
            side === 'right' ? 'right-0' : 'left-0',
            up ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          )}
        >
          {items.filter(Boolean).map((it, i) =>
            it.divider ? (
              <div key={`d${i}`} className="my-1 border-t border-line" role="separator" />
            ) : it.heading ? (
              <div key={`h${i}`} className="px-3 pt-2 pb-1 text-[11.5px] font-medium text-ink-faint">
                {it.heading}
              </div>
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                disabled={it.disabled}
                onClick={() => {
                  setOpen(false)
                  it.onClick?.()
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors hover:bg-tile focus:bg-tile focus:outline-none disabled:opacity-40',
                  it.danger ? 'text-danger-text' : 'text-ink'
                )}
              >
                {it.icon && <it.icon aria-hidden className="text-[15px] text-ink-faint" />}
                {it.label}
              </button>
            )
          )}
        </div>
      )}
    </div>
  )
}
