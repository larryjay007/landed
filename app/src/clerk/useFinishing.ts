import { useEffect, useRef, useState } from 'react'
import type { OrderData } from '../chain'
import { clerkHasServer, finish } from './client'
import { dueNow } from './due'

/** People get their buttons back after this long, whatever the clerk is doing. */
const HOLD_MS = 25_000
const TRIES = 2

/**
 * Asks the clerk to do what is due on this order, and says whether it is doing so now. If it cannot,
 * this turns false and the page's own buttons do the same thing.
 */
export function useFinishing(id: number, data: OrderData | null, now: number, refresh: () => Promise<void>): boolean {
  const due = clerkHasServer && data ? dueNow(data.view, data.receiptViews, now) : []
  const key = due.length ? `${id} ${due.map((d) => (d.kind === 'settle' ? `settle ${d.receipt}` : 'collect')).join()}` : ''
  const [gaveUp, setGaveUp] = useState('')
  const asking = useRef<Promise<void> | null>(null)

  useEffect(() => {
    if (!key) return
    let over = false
    const timer = setTimeout(() => setGaveUp(key), HOLD_MS)
    void (async () => {
      for (let i = 0; i < TRIES && !over; i++) {
        // One request settles and then pays, so when the first half shows up here, wait for the rest.
        await (asking.current ??= finish(id).finally(() => (asking.current = null)))
        if (!over) await refresh()
      }
      if (!over) setGaveUp(key)
    })()
    return () => {
      over = true
      clearTimeout(timer)
    }
  }, [key, id, refresh])

  return key !== '' && gaveUp !== key
}
