import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * Filters URL mein (?severity=High&page=2): refresh / link share karne par wahi view khulta hai.
 *   const [filters, setFilters] = useQueryState({ q: '', severity: '', page: 1 })
 * Default value wale keys URL se hata diye jate hain taake URL saaf rahe.
 */
export function useQueryState(defaults) {
  const [params, setParams] = useSearchParams()
  const key = JSON.stringify(defaults)

  const values = useMemo(() => {
    const out = { ...defaults }
    for (const k of Object.keys(defaults)) {
      const raw = params.get(k)
      if (raw === null) continue
      out[k] = typeof defaults[k] === 'number' ? Number(raw) || defaults[k] : raw
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, key])

  const setValues = useCallback(
    (patch, { resetPage = true } = {}) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          const merged = { ...(resetPage && 'page' in defaults && !('page' in patch) ? { page: defaults.page } : {}), ...patch }
          for (const [k, v] of Object.entries(merged)) {
            if (v === undefined || v === null || v === '' || v === defaults[k]) next.delete(k)
            else next.set(k, String(v))
          }
          return next
        },
        { replace: true }
      )
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setParams, key]
  )

  const reset = useCallback(() => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      Object.keys(defaults).forEach((k) => next.delete(k))
      return next
    }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setParams, key])

  return [values, setValues, reset]
}
