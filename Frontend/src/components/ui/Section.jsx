import { useId, useState } from 'react'
import { HiChevronDown } from 'react-icons/hi2'
import { cn } from '../../utils/cn'

// Khulne / band hone wala form section ("1. Information", "2. Categorization")
export function Section({ title, defaultOpen = true, open: controlled, onToggle, children }) {
  const [inner, setInner] = useState(defaultOpen)
  const open = controlled ?? inner
  const id = useId()
  const toggle = () => (onToggle ? onToggle(!open) : setInner(!open))
  return (
    <section className="overflow-hidden rounded-lg border border-line">
      <h3>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={id}
          className="flex w-full items-center justify-between bg-tile px-4 py-3 text-left text-[13.5px] font-semibold hover:bg-raised"
        >
          {title}
          <HiChevronDown aria-hidden className={cn('text-ink-muted transition-transform', open && 'rotate-180')} />
        </button>
      </h3>
      <div id={id} hidden={!open} className="space-y-4 p-4">
        {children}
      </div>
    </section>
  )
}
