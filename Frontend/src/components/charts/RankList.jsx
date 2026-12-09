import { formatNumber } from '../../utils/format'

// Horizontal bars ki list ("Breakdown by category", "Top agents")
export function RankList({ items = [], color = 'var(--color-brand)', empty = 'No data in this period', renderName }) {
  if (!items.length) return <p className="py-6 text-center text-[13px] text-ink-faint">{empty}</p>
  const max = Math.max(...items.map((i) => i.count), 1)
  return (
    <ul className="space-y-2.5">
      {items.map((it) => (
        <li key={it.name}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[12.5px]">
            <span className="truncate text-ink-muted" title={it.name}>
              {renderName ? renderName(it) : it.name}
            </span>
            <span className="font-medium tabular">{formatNumber(it.count)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-raised">
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${(it.count / max) * 100}%`, background: it.color || color }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
