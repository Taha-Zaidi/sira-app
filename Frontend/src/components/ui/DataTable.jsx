import { useRef, useState, useCallback } from 'react'
import { HiArrowsUpDown, HiChevronUp, HiChevronDown, HiOutlineViewColumns } from 'react-icons/hi2'
import { useLocalStorage } from '../../hooks/useLocalStorage'
import { useDismiss } from '../../hooks/useDismiss'
import { cn } from '../../utils/cn'
import { Skeleton, ErrorState } from './Feedback'
import { Pagination, PageSizeSelect, ShowingText } from './Pagination'

// Tailwind ko poori class strings dikhni chahiye, is liye map
const HIDE_BELOW = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
}

function ColumnsMenu({ columns, hidden, onToggle }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, close, open)
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <HiOutlineViewColumns aria-hidden />
        <span className="hidden sm:inline">Columns</span>
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-1.5 w-56 rounded-lg border border-line bg-panel p-2 shadow-pop animate-fade-in">
          <p className="px-2 pb-1.5 text-[12px] text-ink-faint">Show columns</p>
          {columns
            .filter((c) => c.hideable !== false)
            .map((c) => (
              <label key={c.key} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] hover:bg-tile">
                <input
                  type="checkbox"
                  className="accent-[var(--color-brand)]"
                  checked={!hidden.includes(c.key)}
                  onChange={() => onToggle(c.key)}
                />
                {c.header}
              </label>
            ))}
        </div>
      )}
    </div>
  )
}

/**
 * Har list page ki ek hi table.
 * columns: [{ key, header, render?, sortKey?, align?, className?, hideBelow?, hideable?, defaultHidden?, width? }]
 */
export function DataTable({
  columns,
  rows = [],
  rowKey = (r) => r._id,
  loading,
  error,
  onRetry,
  sort,
  onSort,
  selectable,
  selected,
  onSelectedChange,
  onRowClick,
  rowLabel,
  empty,
  storageKey,
  pagination,
  onPage,
  onLimit,
  toolbar,
  className,
}) {
  const [hidden, setHidden] = useLocalStorage(
    storageKey ? `sira_cols_${storageKey}` : 'sira_cols_tmp',
    columns.filter((c) => c.defaultHidden).map((c) => c.key)
  )
  const visible = columns.filter((c) => !hidden.includes(c.key))
  const toggleColumn = (key) => setHidden((h) => (h.includes(key) ? h.filter((k) => k !== key) : [...h, key]))

  const ids = rows.map(rowKey)
  const allSelected = selectable && ids.length > 0 && ids.every((id) => selected?.has(id))
  const someSelected = selectable && ids.some((id) => selected?.has(id))

  const toggleAll = () => {
    const next = new Set(selected)
    if (allSelected) ids.forEach((id) => next.delete(id))
    else ids.forEach((id) => next.add(id))
    onSelectedChange(next)
  }
  const toggleOne = (id) => {
    const next = new Set(selected)
    next.has(id) ? next.delete(id) : next.add(id)
    onSelectedChange(next)
  }

  const showSkeleton = loading && rows.length === 0
  const colSpan = visible.length + (selectable ? 1 : 0)

  return (
    <div className={cn('panel overflow-hidden', className)}>
      {(toolbar || pagination || storageKey) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            {pagination && <ShowingText page={pagination.page} limit={pagination.limit} total={pagination.total} />}
            {toolbar}
          </div>
          <div className="flex items-center gap-1">
            {onLimit && pagination && <PageSizeSelect value={pagination.limit} onChange={onLimit} />}
            {storageKey && <ColumnsMenu columns={columns} hidden={hidden} onToggle={toggleColumn} />}
          </div>
        </div>
      )}

      <div className={cn('scroll-x relative', loading && rows.length > 0 && 'opacity-60 transition-opacity')} aria-busy={loading || undefined}>
        <table className="table">
          <thead>
            <tr>
              {selectable && (
                <th className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all rows on this page"
                    className="accent-[var(--color-brand)]"
                    checked={allSelected}
                    ref={(el) => el && (el.indeterminate = !allSelected && someSelected)}
                    onChange={toggleAll}
                  />
                </th>
              )}
              {visible.map((c) => {
                const sortable = Boolean(c.sortKey && onSort)
                const active = sortable && sort?.sort === c.sortKey
                const Icon = !active ? HiArrowsUpDown : sort.order === 'asc' ? HiChevronUp : HiChevronDown
                return (
                  <th
                    key={c.key}
                    scope="col"
                    style={c.width ? { width: c.width } : undefined}
                    className={cn(c.hideBelow && HIDE_BELOW[c.hideBelow], c.align === 'right' && 'text-right', c.align === 'center' && 'text-center')}
                    aria-sort={active ? (sort.order === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    {sortable ? (
                      <button type="button" onClick={() => onSort(c.sortKey)} className="inline-flex items-center gap-1 hover:text-ink">
                        {c.header}
                        <Icon aria-hidden className={cn('text-[13px]', active ? 'text-brand' : 'opacity-40')} />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {showSkeleton &&
              Array.from({ length: 6 }, (_, i) => (
                <tr key={`s${i}`}>
                  {selectable && (
                    <td>
                      <Skeleton className="h-4 w-4" />
                    </td>
                  )}
                  {visible.map((c) => (
                    <td key={c.key} className={cn(c.hideBelow && HIDE_BELOW[c.hideBelow])}>
                      <Skeleton className="h-4 w-[70%]" />
                    </td>
                  ))}
                </tr>
              ))}

            {!loading && error && rows.length === 0 && (
              <tr>
                <td colSpan={colSpan}>
                  <ErrorState error={error} onRetry={onRetry} />
                </td>
              </tr>
            )}

            {!loading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={colSpan}>{empty}</td>
              </tr>
            )}

            {rows.map((row) => {
              const id = rowKey(row)
              const isSel = selectable && selected?.has(id)
              return (
                <tr
                  key={id}
                  data-selected={isSel || undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(onRowClick && 'cursor-pointer')}
                >
                  {selectable && (
                    <td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        className="accent-[var(--color-brand)]"
                        aria-label={`Select ${rowLabel ? rowLabel(row) : 'row'}`}
                        checked={Boolean(isSel)}
                        onChange={() => toggleOne(id)}
                      />
                    </td>
                  )}
                  {visible.map((c) => (
                    <td
                      key={c.key}
                      className={cn(c.hideBelow && HIDE_BELOW[c.hideBelow], c.align === 'right' && 'text-right', c.align === 'center' && 'text-center', c.className)}
                    >
                      {c.render ? c.render(row) : row[c.key] ?? '—'}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex justify-center border-t border-line px-3 py-2.5 sm:justify-end">
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onPage={onPage} />
        </div>
      )}
    </div>
  )
}
