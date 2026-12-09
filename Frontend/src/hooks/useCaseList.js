import { useCallback, useMemo, useState } from 'react'
import { ticketsApi } from '../api/endpoints'
import { useApi } from './useApi'
import { useDebounce } from './useDebounce'
import { useQueryState } from './useQueryState'
import { useToast } from '../context/ToastContext'
import { useExport } from './useExport'

const CASE_FILTER_DEFAULTS = {
  q: '', severity: '', status: '', category: '', source: '', assigned: '', from: '', to: '',
  sort: 'createdAt', order: 'desc', page: 1, limit: 20,
}

/**
 * Cases list ki saari logic (Cases page aur Incident Management dono yahi use karte hain):
 * URL filters, debounced search, fetch, sort, selection, bulk status, CSV export.
 * `fixed` = woh filters jo page khud lagata hai (jaise stage: 'incident').
 */
export function useCaseList(fixed = {}) {
  const [filters, setFilters, resetFilters] = useQueryState(CASE_FILTER_DEFAULTS)
  const [selected, setSelected] = useState(() => new Set())
  const [busy, setBusy] = useState(false)
  const { addToast } = useToast()
  const q = useDebounce(filters.q, 350)
  const fixedKey = JSON.stringify(fixed)

  const params = useMemo(() => {
    const { assigned, q: _q, ...rest } = filters
    return {
      ...rest,
      q,
      ...(assigned === 'me' ? { assignedTo: 'me' } : assigned === 'none' ? { unassigned: 'true' } : {}),
      ...fixed,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, q, fixedKey])

  const { data, loading, error, reload } = useApi((signal) => ticketsApi.list(params, signal), [JSON.stringify(params)])

  const onSort = useCallback(
    (key) => setFilters({ sort: key, order: filters.sort === key && filters.order === 'desc' ? 'asc' : 'desc' }, { resetPage: false }),
    [filters.sort, filters.order, setFilters]
  )

  const bulkStatus = async (status) => {
    if (!selected.size) return
    setBusy(true)
    try {
      const res = await ticketsApi.bulkStatus([...selected], status)
      addToast(`${res.updated} case${res.updated === 1 ? '' : 's'} set to ${status}`, 'success')
      setSelected(new Set())
      reload()
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const exporter = useExport()
  const exportCases = (format = 'csv') =>
    exporter.run(format, () => ticketsApi.exportCases({ ...params, page: undefined, limit: undefined }, format))

  const activeFilterCount = ['q', 'severity', 'status', 'category', 'source', 'assigned', 'from', 'to'].filter((k) => filters[k]).length

  return {
    filters, setFilters, resetFilters, activeFilterCount,
    tickets: data?.tickets || [], pagination: data?.pagination, loading, error, reload,
    sort: { sort: filters.sort, order: filters.order }, onSort,
    selected, setSelected, bulkStatus, exportCases, exporting: exporter.busy, busy,
  }
}
