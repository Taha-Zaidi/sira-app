import { NavLink } from 'react-router-dom'
import { cn } from '../../utils/cn'
import { initials } from '../../utils/format'

export function PageHeader({ title, description, actions, children, className }) {
  return (
    <header className={cn('mb-5', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">{title}</h1>
          {description && <p className="mt-1 text-[13px] text-ink-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </header>
  )
}

export function Panel({ title, actions, children, className, bodyClassName, as: Tag = 'section' }) {
  return (
    <Tag className={cn('panel', className)}>
      {(title || actions) && (
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          {title && <h2 className="text-[14px] font-semibold">{title}</h2>}
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </Tag>
  )
}

/**
 * Segmented tabs (video ka "All | Incident | Threat Intel Case").
 * items: [{ value, label, count?, to? }]. `to` diya ho to NavLink (URL tab), warna onChange.
 */
export function Tabs({ items, value, onChange, className, label = 'Sections', size = 'md' }) {
  const base = cn(
    'relative inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-colors sm:flex-none',
    size === 'sm' ? 'h-7 px-3 text-[12.5px]' : 'h-9 px-4 text-[13px] sm:min-w-28'
  )
  const idle = 'text-ink-muted hover:bg-raised hover:text-ink'
  const active = 'bg-brand text-white shadow-[0_6px_18px_-6px_rgb(59_142_240/0.7)]'

  return (
    <div role="tablist" aria-label={label} className={cn('scroll-x flex gap-1 rounded-[9px] border border-line bg-tile', size === 'sm' ? 'p-0.5' : 'p-1', className)}>
      {items.map((it) => {
        const content = (
          <>
            {it.label}
            {it.count !== undefined && it.count !== null && (
              <span className="rounded bg-black/20 px-1.5 text-[11px] tabular">{it.count}</span>
            )}
          </>
        )
        if (it.to) {
          return (
            <NavLink
              key={it.value}
              to={it.to}
              end
              role="tab"
              className={({ isActive }) => cn(base, isActive ? active : idle)}
            >
              {content}
            </NavLink>
          )
        }
        const selected = it.value === value
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            aria-selected={selected}
            className={cn(base, selected ? active : idle)}
            onClick={() => onChange(it.value)}
          >
            {content}
          </button>
        )
      })}
    </div>
  )
}

export function Avatar({ name, size = 32, className }) {
  // naam se hamesha ek hi rang
  let h = 0
  for (const ch of name || '') h = (h * 31 + ch.charCodeAt(0)) % 360
  return (
    <span
      aria-hidden
      className={cn('inline-grid shrink-0 place-items-center rounded-full font-semibold text-white', className)}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${h} 45% 38%)` }}
    >
      {initials(name)}
    </span>
  )
}

// Label / value ki list (case details)
export function DetailList({ items, className }) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-3 sm:grid-cols-2', className)}>
      {items.filter(Boolean).map((it) => (
        <div key={it.label} className={cn('min-w-0', it.wide && 'sm:col-span-2')}>
          <dt className="text-[12px] text-ink-faint">{it.label}</dt>
          <dd className="mt-0.5 break-words text-[13.5px] text-ink">{it.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}
