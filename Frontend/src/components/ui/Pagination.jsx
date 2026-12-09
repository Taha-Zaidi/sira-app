import { HiChevronLeft, HiChevronRight } from 'react-icons/hi2'
import { PAGE_SIZES } from '../../constant/options'
import { formatNumber } from '../../utils/format'
import { cn } from '../../utils/cn'

// 1 … 4 5 6 … 20
function pageList(page, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const set = new Set([1, total, page - 1, page, page + 1])
  const pages = [...set].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)
  const out = []
  pages.forEach((p, i) => {
    if (i && p - pages[i - 1] > 1) out.push(`gap${p}`)
    out.push(p)
  })
  return out
}

export function ShowingText({ page, limit, total }) {
  if (!total) return <span className="text-[12.5px] text-ink-muted">No results</span>
  const start = (page - 1) * limit + 1
  const end = Math.min(page * limit, total)
  return (
    <span className="text-[12.5px] text-ink-muted tabular">
      Showing {formatNumber(start)}–{formatNumber(end)} of {formatNumber(total)}
    </span>
  )
}

export function PageSizeSelect({ value, onChange }) {
  return (
    <label className="inline-flex items-center gap-2 text-[12.5px] text-ink-muted">
      Rows
      <select className="chip-select" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {PAGE_SIZES.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </label>
  )
}

export function Pagination({ page, totalPages, onPage, className }) {
  if (!totalPages || totalPages <= 1) return null
  const btn = 'grid h-8 min-w-8 place-items-center rounded-md px-2 text-[12.5px] tabular transition-colors'
  return (
    <nav aria-label="Pagination" className={cn('flex items-center gap-1', className)}>
      <button type="button" className={cn(btn, 'text-ink-muted hover:bg-tile disabled:opacity-30')} onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page">
        <HiChevronLeft aria-hidden />
      </button>
      {pageList(page, totalPages).map((p) =>
        typeof p === 'string' ? (
          <span key={p} className="px-1 text-ink-faint" aria-hidden>
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onPage(p)}
            aria-current={p === page ? 'page' : undefined}
            className={cn(btn, p === page ? 'bg-brand text-white' : 'text-ink-muted hover:bg-tile hover:text-ink')}
          >
            {p}
          </button>
        )
      )}
      <button type="button" className={cn(btn, 'text-ink-muted hover:bg-tile disabled:opacity-30')} onClick={() => onPage(page + 1)} disabled={page >= totalPages} aria-label="Next page">
        <HiChevronRight aria-hidden />
      </button>
    </nav>
  )
}
