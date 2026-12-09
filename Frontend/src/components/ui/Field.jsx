import { forwardRef, useId } from 'react'
import { cn } from '../../utils/cn'

/**
 * Label + control + error/hint. Child ko id aur aria props khud mil jate hain:
 *   <Field label="Email" error={err}>{(p) => <Input {...p} />}</Field>
 * ya seedha element: <Field label="Email"><Input /></Field> (tab htmlFor dein)
 */
export function Field({ label, error, hint, required, className, children, htmlFor }) {
  const autoId = useId()
  const id = htmlFor || autoId
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  const controlProps = { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy, required }

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="label">
          {label}
          {required && <span className="ml-0.5 text-sev-critical" aria-hidden>*</span>}
        </label>
      )}
      {typeof children === 'function' ? children(controlProps) : children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-[12px] text-sev-critical">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[12px] text-ink-faint">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export const Input = forwardRef(function Input({ className, icon: Icon, ...props }, ref) {
  if (!Icon) return <input ref={ref} className={cn('control', className)} {...props} />
  return (
    <div className={cn('relative', className)}>
      <Icon aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
      <input ref={ref} className="control pl-8" {...props} />
    </div>
  )
})

export const Textarea = forwardRef(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn('control', className)} {...props} />
})

// options: ['A','B'] ya [{value,label}]
export const Select = forwardRef(function Select({ options = [], placeholder, className, ...props }, ref) {
  return (
    <select ref={ref} className={cn('control', className)} {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => {
        const opt = typeof o === 'string' ? { value: o, label: o } : o
        return (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        )
      })}
    </select>
  )
})

// Filter bar ka "Severity: All" style select
export function FilterSelect({ label, value, onChange, options, allLabel = 'All' }) {
  return (
    <label className="relative inline-flex">
      <span className="sr-only">{label}</span>
      <select
        className="chip-select"
        data-active={Boolean(value)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
      >
        <option value="">{`${label}: ${allLabel}`}</option>
        {options.map((o) => {
          const opt = typeof o === 'string' ? { value: o, label: o } : o
          return (
            <option key={opt.value} value={opt.value}>
              {`${label}: ${opt.label}`}
            </option>
          )
        })}
      </select>
    </label>
  )
}

export function Switch({ checked, onChange, label, description, disabled }) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-[13px] font-medium text-ink">
          {label}
        </label>
        {description && <p className="mt-0.5 text-[12.5px] text-ink-muted">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50',
          checked ? 'bg-brand' : 'bg-raised'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform',
            checked && 'translate-x-4'
          )}
        />
      </button>
    </div>
  )
}
