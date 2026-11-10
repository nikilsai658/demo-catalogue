import { useCallback, useEffect, useState, type SetStateAction } from 'react'

interface AsyncState<T> {
  key: string | null
  data: T | null
  error: string | null
}

/**
 * Runs an async loader whenever `deps` change; exposes data/loading/error and reload().
 * While reloading, the previous data stays available so lists don't flash empty.
 */
export function useAsync<T>(loader: () => Promise<T>, deps: unknown[]) {
  const [tick, setTick] = useState(0)
  const key = JSON.stringify([...deps, tick])
  const [state, setState] = useState<AsyncState<T>>({ key: null, data: null, error: null })

  useEffect(() => {
    let cancelled = false
    loader()
      .then((data) => !cancelled && setState({ key, data, error: null }))
      .catch(
        (e: unknown) =>
          !cancelled &&
          setState((s) => ({ key, data: s.data, error: e instanceof Error ? e.message : String(e) })),
      )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  const setData = useCallback(
    (action: SetStateAction<T | null>) =>
      setState((s) => ({
        ...s,
        data: typeof action === 'function' ? (action as (prev: T | null) => T | null)(s.data) : action,
      })),
    [],
  )

  const settled = state.key === key
  return {
    data: state.data,
    loading: !settled,
    error: settled ? state.error : null,
    reload,
    setData,
  }
}

/** Debounces a fast-changing value (e.g. search input). */
export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}
