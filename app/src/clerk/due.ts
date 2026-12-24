/** What can be finished on an order without anybody deciding anything. Shared by the page and the clerk's server. */
import { type OrderView, type ReceiptView, settleableAt } from '../actions'

export type Due = { kind: 'settle'; receipt: number } | { kind: 'collect' }

/** Everything that is due now: counts whose time is up, then the supplier's money. */
export function dueNow(order: OrderView, receipts: ReceiptView[], now: number): Due[] {
  const due: Due[] = []
  if (order.status === 'Accepted')
    for (const r of receipts) {
      const at = settleableAt(order, r)
      if (at !== null && now >= at) due.push({ kind: 'settle', receipt: r.number })
    }
  if (order.unpaid > 0n) due.push({ kind: 'collect' })
  return due
}
