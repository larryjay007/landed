/**
 * Who can do what to an order, at a given moment. This mirrors the contract's rules so the app
 * only offers buttons that will work. The contract is still what decides: a stale button is
 * refused on chain.
 *
 * All times are in seconds, on the chain's clock.
 */

export type Role = 'buyer' | 'supplier' | 'receiver' | 'arbiter'

export interface OrderView {
  status: 'Funded' | 'Accepted' | 'Closed' | 'Cancelled'
  acceptBy: number
  deadline: number
  disputeWindow: number
  rulingWindow: number
  unpaid: bigint
  openReceipts: number
  lines: { claimOpen: boolean }[]
}

export interface ReceiptView {
  number: number
  line: number
  state: 'Claimed' | 'Pending' | 'Disputed' | 'Settled'
  recordedAt: number
  disputedAt: number
  /** What finally counted, in thousandths of a unit. Zero until settled. */
  qtyFinal: bigint
}

export type Action =
  | { kind: 'accept' | 'cancel' | 'reclaim' | 'collect' }
  | { kind: 'record' | 'claim'; line: number }
  | { kind: 'answer' | 'dispute' | 'rule' | 'settle'; receipt: number; line: number }

/** The first moment nobody can dispute this count, or the receiver can no longer answer a claim. */
export const windowEnd = (order: OrderView, r: ReceiptView) => r.recordedAt + order.disputeWindow

/** The first moment the arbiter can no longer rule on this receipt. */
export const rulingEnd = (order: OrderView, r: ReceiptView) =>
  (r.state === 'Claimed' ? windowEnd(order, r) : r.disputedAt) + order.rulingWindow

/** The last moment the supplier can claim a delivery. */
export const claimsUntil = (order: OrderView) => order.deadline + order.disputeWindow

/** The first moment anyone can make this receipt final without deciding anything. */
export function settleableAt(order: OrderView, r: ReceiptView): number | null {
  if (r.state === 'Pending') return windowEnd(order, r)
  if (r.state === 'Disputed' || r.state === 'Claimed') return rulingEnd(order, r)
  return null
}

export function actionsFor(role: Role, order: OrderView, receipts: ReceiptView[], now: number): Action[] {
  const actions: Action[] = []
  if (role === 'supplier' && order.unpaid > 0n) actions.push({ kind: 'collect' })

  if (order.status === 'Funded') {
    if (role === 'buyer') actions.push({ kind: 'cancel' })
    if (role === 'supplier' && now <= order.acceptBy) actions.push({ kind: 'accept' })
    return actions
  }
  if (order.status !== 'Accepted') return actions

  for (const r of receipts) {
    const at = { receipt: r.number, line: r.line }
    if (r.state === 'Pending' && now < windowEnd(order, r) && (role === 'buyer' || role === 'supplier'))
      actions.push({ kind: 'dispute', ...at })
    if (r.state === 'Claimed' && role === 'receiver' && now < windowEnd(order, r)) actions.push({ kind: 'answer', ...at })
    if (role === 'arbiter') {
      const theirTurn = r.state === 'Disputed' || (r.state === 'Claimed' && now >= windowEnd(order, r))
      if (theirTurn && now < rulingEnd(order, r)) actions.push({ kind: 'rule', ...at })
    }
    const settleable = settleableAt(order, r)
    if (settleable !== null && now >= settleable) actions.push({ kind: 'settle', ...at })
  }

  order.lines.forEach((line, index) => {
    if (line.claimOpen) return
    if (role === 'receiver' && now <= order.deadline) actions.push({ kind: 'record', line: index })
    if (role === 'supplier' && now <= claimsUntil(order)) actions.push({ kind: 'claim', line: index })
  })

  if (role === 'buyer' && now > claimsUntil(order) && order.openReceipts === 0) actions.push({ kind: 'reclaim' })
  return actions
}

/** Where an order stands. The clerk has a sentence for each of these in every language. */
export type StepKind =
  | 'accept'
  | 'accept_late'
  | 'collect'
  | 'answer_claim'
  | 'rule_dispute'
  | 'rule_claim'
  | 'dispute_window'
  | 'settle'
  | 'more_goods'
  | 'goods'
  | 'claim_period'
  | 'reclaim'

export interface Step {
  kind: StepKind
  /** Whose move it is. */
  role: Role
  /** The count this is about, if it is about one. */
  receipt?: number
  /** What to tell the visitor. */
  text: string
  /** If set, nothing more happens until this moment. */
  waitUntil?: number
}

/** Whether any goods have been counted and made final. */
export const someArrived = (receipts: ReceiptView[]) => receipts.some((r) => r.state === 'Settled' && r.qtyFinal > 0n)

/**
 * The most useful thing that can happen next, in words for someone who has never seen an order.
 * `rest` names the money the buyer would take back. A text with `waitUntil` ends where the time goes.
 */
export function nextStep(order: OrderView, receipts: ReceiptView[], now: number, rest = 'the rest of the money'): Step | null {
  if (order.status === 'Funded') {
    return now <= order.acceptBy
      ? { kind: 'accept', role: 'supplier', text: 'The money is locked. Now the supplier accepts the order.' }
      : { kind: 'accept_late', role: 'buyer', text: 'The supplier did not accept in time. The buyer can cancel and take the money back.' }
  }
  if (order.unpaid > 0n) return { kind: 'collect', role: 'supplier', text: 'There is money waiting for the supplier. They can collect it.' }
  if (order.status !== 'Accepted') return null

  for (const r of receipts) {
    if (r.state === 'Settled') continue
    if (r.state === 'Claimed' && now < windowEnd(order, r))
      return { kind: 'answer_claim', role: 'receiver', receipt: r.number, text: 'The supplier says goods were delivered. The store keeper answers with what they counted.' }
    if (r.state !== 'Pending' && now < rulingEnd(order, r))
      return {
        kind: r.state === 'Disputed' ? 'rule_dispute' : 'rule_claim',
        role: 'arbiter',
        receipt: r.number,
        text:
          r.state === 'Disputed'
            ? 'The count is disputed. The arbiter decides how many arrived.'
            : 'The store keeper did not answer. The arbiter decides how many arrived.',
      }
    const at = settleableAt(order, r)!
    if (now < at)
      return {
        kind: 'dispute_window',
        role: 'buyer',
        receipt: r.number,
        text: 'The count is in. If it is wrong, the buyer or the supplier can dispute it now. If neither does, it can be made final in',
        waitUntil: at,
      }
    return { kind: 'settle', role: 'buyer', receipt: r.number, text: 'Time is up on this count. Anyone on the order can now press Settle to make it final.' }
  }

  const arrived = someArrived(receipts)
  if (now <= order.deadline)
    return arrived
      ? {
          kind: 'more_goods',
          role: 'buyer',
          text: `The supplier has been paid for what arrived. More can still come. If nothing does, the buyer can take back ${rest} in`,
          waitUntil: claimsUntil(order) + 1,
        }
      : { kind: 'goods', role: 'receiver', text: 'The goods are on their way. When they arrive, the store keeper counts them.' }
  if (now <= claimsUntil(order))
    return {
      kind: 'claim_period',
      role: 'supplier',
      text: 'The time to deliver is over. The supplier can still claim a delivery that nobody counted, for another',
      waitUntil: claimsUntil(order) + 1,
    }
  return {
    kind: 'reclaim',
    role: 'buyer',
    text: arrived
      ? `The time to deliver is over. The buyer can now take back ${rest}, for what did not arrive.`
      : 'The time to deliver ran out before any goods were counted. The buyer can take all the money back.',
  }
}
