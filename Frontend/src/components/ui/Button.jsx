import { forwardRef } from 'react'
import { cn } from '../../utils/cn'
import { Spinner } from './Feedback'

const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
}

export const Button = forwardRef(function Button(
  { variant = 'secondary', size, icon: Icon, iconRight: IconRight, loading = false, className, children, type = 'button', disabled, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn('btn', VARIANTS[variant], size === 'sm' && 'btn-sm', className)}
      {...props}
    >
      {loading ? <Spinner size={14} /> : Icon && <Icon aria-hidden className="shrink-0 text-[1.05em]" />}
      {children}
      {IconRight && <IconRight aria-hidden className="shrink-0 text-[1.05em] opacity-80" />}
    </button>
  )
})

// Sirf icon wala button: label screen reader + tooltip ke liye zaroori hai
export const IconButton = forwardRef(function IconButton(
  { icon: Icon, label, variant = 'ghost', size, className, badge, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn('btn btn-icon relative', VARIANTS[variant], size === 'sm' && 'btn-sm', className)}
      {...props}
    >
      <Icon aria-hidden className="text-[1.15em]" />
      {badge ? (
        <span className="absolute -top-1 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-sev-critical px-1 text-[10px] font-semibold leading-none text-white tabular">
          {badge}
        </span>
      ) : null}
    </button>
  )
})
