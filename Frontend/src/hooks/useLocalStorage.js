import { useCallback, useState } from 'react'

export function useLocalStorage(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : JSON.parse(raw)
    } catch {
      return initial
    }
  })
  const update = useCallback(
    (next) => {
      setValue((prev) => {
        const v = typeof next === 'function' ? next(prev) : next
        try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* ignore */ }
        return v
      })
    },
    [key]
  )
  return [value, update]
}
