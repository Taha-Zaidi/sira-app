import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Data fetch karne ka standard hook.
 *   const { data, loading, error, reload, setData } = useApi((signal) => ticketsApi.list(params, signal), [key])
 * - deps badalne par purani request cancel (AbortController), race condition nahi
 * - reload() se dobara (jaise save ke baad)
 * - pehli baar ke baad purana data dikhta rehta hai jab naya aa raha ho (table jhapakta nahi)
 */
export function useApi(fetcher, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, loading: enabled, error: null })
  const [nonce, setNonce] = useState(0)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  useEffect(() => {
    if (!enabled) {
      setState((s) => ({ ...s, loading: false }))
      return undefined
    }
    const controller = new AbortController()
    setState((s) => ({ ...s, loading: true, error: null }))
    Promise.resolve()
      .then(() => fetcherRef.current(controller.signal))
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: null })
      })
      .catch((error) => {
        if (controller.signal.aborted || error?.isAbort) return
        setState((s) => ({ ...s, loading: false, error }))
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce, enabled])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }))
  }, [])

  return { ...state, reload, setData }
}
