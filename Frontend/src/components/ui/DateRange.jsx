import { HiArrowLongRight } from 'react-icons/hi2'
import { cn } from '../../utils/cn'

// Video ka "April 17, 2026 → May 17, 2026". Khali chhorein to koi had nahi.
export function DateRange({ from, to, onChange, className }) {
  return (
    <div className={cn('flex items-center gap-1.5 rounded-md border border-line bg-base px-1.5', className)}>
      <input
        type="date"
        aria-label="From date"
        className="h-8 min-w-0 flex-1 bg-transparent px-1 text-[12.5px] text-ink focus:outline-none"
        value={from || ''}
        max={to || undefined}
        onChange={(e) => onChange({ from: e.target.value, to })}
      />
      <HiArrowLongRight aria-hidden className="shrink-0 text-ink-faint" />
      <input
        type="date"
        aria-label="To date"
        className="h-8 min-w-0 flex-1 bg-transparent px-1 text-[12.5px] text-ink focus:outline-none"
        value={to || ''}
        min={from || undefined}
        onChange={(e) => onChange({ from, to: e.target.value })}
      />
    </div>
  )
}
