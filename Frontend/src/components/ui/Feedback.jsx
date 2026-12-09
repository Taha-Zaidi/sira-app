import { HiOutlineExclamationTriangle } from 'react-icons/hi2'
import { cn } from '../../utils/cn'

export function Spinner({ size = 18, className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={cn('animate-spin', className)}
      role="status"
      aria-label="Loading"
    >
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export function Skeleton({ className }) {
  return <div aria-hidden className={cn('skeleton', className)} />
}

export function Logo({ className, withText = true }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-ink', className)}>
      <svg viewBox="0 0 32 32" className="h-[1.6em] w-[1.6em]" aria-hidden>
        <path d="M19.5 4 9 18h6.5L12.5 28 23 14h-6.5z" fill="var(--color-brand)" />
      </svg>
      {withText && <span className="text-[1.05em] font-semibold tracking-[0.18em]">SIRA</span>}
    </span>
  )
}

// Poore page ka loader (video jaisa: logo + chalte hue dots)
export function PageLoader({ label = 'Loading' }) {
  return (
    <div className="grid min-h-[50vh] place-items-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4 text-ink-faint">
        <Logo className="text-lg opacity-70" />
        <div className="flex gap-1.5" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="h-2 w-2 rounded-full bg-brand"
              style={{ animation: `pulse-dot 1s ${i * 0.15}s ease-in-out infinite` }}
            />
          ))}
        </div>
        <span className="sr-only">{label}</span>
      </div>
      <style>{'@keyframes pulse-dot{0%,100%{opacity:.25;transform:translateY(0)}50%{opacity:1;transform:translateY(-4px)}}'}</style>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {Icon && (
        <div className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-tile text-xl text-ink-faint">
          <Icon aria-hidden />
        </div>
      )}
      <p className="font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry, className }) {
  const offline = error?.isNetworkError
  return (
    <div role="alert" className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      <div className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-sev-critical/15 text-xl text-sev-critical">
        <HiOutlineExclamationTriangle aria-hidden />
      </div>
      <p className="font-medium">{offline ? 'Server is not reachable' : 'This section could not load'}</p>
      <p className="mt-1 max-w-md text-[13px] text-ink-muted">{error?.message || 'Unexpected error'}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm mt-4" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}
