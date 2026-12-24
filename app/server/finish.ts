/**
 * Finishes what is due on an order: settles counts whose time is up, and sends the supplier's money.
 * The contract lets anyone make these two calls and pays only the supplier, so the account that signs
 * here can move an order along but cannot take or redirect anything. No model is involved.
 */
import type { OrderData } from '../src/chain'
import { type Due, dueNow } from '../src/clerk/due'

export interface Chain {
  load: (id: number) => Promise<OrderData>
  now: () => number
  settle: (id: number, receipt: number) => Promise<void>
  collect: (id: number) => Promise<void>
  tokenId: string
  pause: (ms: number) => Promise<void>
}

export interface Finished {
  settled: number[]
  paid: boolean
  /** True when something is still due: the network refused, or the supplier's account cannot take the money. */
  left: boolean
}

const ATTEMPTS = 3

export async function finish(id: number, chain: Chain): Promise<Finished> {
  const done: Finished = { settled: [], paid: false, left: false }
  const failures = new Map<string, number>()
  const name = (due: Due) => (due.kind === 'settle' ? `settle ${due.receipt}` : 'collect')
  for (;;) {
    // Read again after every step: a person or another visitor may have done it meanwhile.
    const data = await chain.load(id)
    if (data.order.token !== chain.tokenId) return done
    const due = dueNow(data.view, data.receiptViews, chain.now())
    const next = due.find((d) => (failures.get(name(d)) ?? 0) < ATTEMPTS)
    if (!next) return { ...done, left: due.length > 0 }
    try {
      if (next.kind === 'settle') {
        await chain.settle(id, next.receipt)
        done.settled.push(next.receipt)
      } else {
        await chain.collect(id)
        done.paid = true
      }
    } catch {
      failures.set(name(next), (failures.get(name(next)) ?? 0) + 1)
      await chain.pause(1000 + Math.random() * 2000)
    }
  }
}
