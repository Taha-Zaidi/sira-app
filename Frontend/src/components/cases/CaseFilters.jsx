import { HiOutlineMagnifyingGlass, HiOutlineXMark } from 'react-icons/hi2'
import { CATEGORIES, SEVERITIES, SOURCES, STATUSES } from '../../constant/options'
import { DateRange, FilterSelect, Input } from '../ui'

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'closed', label: 'Finished' },
  ...STATUSES.map((s) => ({ value: s, label: s })),
]

// Video ka filter bar: search, "Severity: All", "Member: All", "Source: All", date range
export function CaseFilters({ filters, setFilters, resetFilters, activeCount, hide = [], soc = true }) {
  const show = (k) => !hide.includes(k)
  return (
    <div className="panel mb-4 flex flex-col gap-2 p-2.5 lg:flex-row lg:flex-wrap lg:items-center">
      <Input
        icon={HiOutlineMagnifyingGlass}
        type="search"
        placeholder="Search title, case ID or IP"
        aria-label="Search cases"
        value={filters.q}
        onChange={(e) => setFilters({ q: e.target.value })}
        className="w-full lg:w-72"
      />
      <div className="flex flex-wrap items-center gap-1">
        {show('severity') && <FilterSelect label="Severity" value={filters.severity} onChange={(v) => setFilters({ severity: v })} options={SEVERITIES} />}
        {show('status') && <FilterSelect label="Status" value={filters.status} onChange={(v) => setFilters({ status: v })} options={STATUS_OPTIONS} />}
        {show('category') && soc && <FilterSelect label="Category" value={filters.category} onChange={(v) => setFilters({ category: v })} options={CATEGORIES} />}
        {show('source') && soc && <FilterSelect label="Source" value={filters.source} onChange={(v) => setFilters({ source: v })} options={SOURCES} />}
        {show('assigned') && soc && (
          <FilterSelect
            label="Member"
            value={filters.assigned}
            onChange={(v) => setFilters({ assigned: v })}
            options={[
              { value: 'me', label: 'Assigned to me' },
              { value: 'none', label: 'Unassigned' },
            ]}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
        <DateRange from={filters.from} to={filters.to} onChange={(r) => setFilters(r)} className="w-full sm:w-auto" />
        {activeCount > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
            <HiOutlineXMark aria-hidden />
            Clear filters ({activeCount})
          </button>
        )}
      </div>
    </div>
  )
}
