/**
 * What the clerk says. Given a topic, who is asking and the order as the contract holds it, this
 * picks prepared sentences and the figures that go in them. It never calculates what anyone is owed.
 */
import {
  type Action,
  type OrderView,
  type ReceiptView,
  type Role,
  type Step,
  claimsUntil,
  nextStep,
  rulingEnd,
  someArrived,
  windowEnd,
} from '../actions'
import type { Topic } from './understanding'

/** A sentence, by its name in the word lists, and what goes in its gaps. */
export interface Say {
  key: SentenceKey
  money?: bigint
  /** The money returned to the buyer, in the one sentence that states two amounts. */
  refunded?: bigint
  qty?: bigint
  time?: number
  span?: number
  role?: Role
}

export type SentenceKey =
  | 'your_turn'
  | 'their_turn'
  | 'now_accept'
  | 'now_accept_late'
  | 'now_collect'
  | 'now_answer_claim'
  | 'now_rule_dispute'
  | 'now_rule_claim'
  | 'now_dispute_window'
  | 'now_settle'
  | 'now_more_goods'
  | 'now_goods'
  | 'now_claim_period'
  | 'now_reclaim'
  | 'finished'
  | 'cancelled'
  | 'locked'
  | 'can_cancel'
  | 'paid_by_count'
  | 'advance'
  | 'not_before'
  | 'trusts_count'
  | 'accept_first'
  | 'how_paid'
  | 'rest_back'
  | 'open_count'
  | 'can_dispute'
  | 'no_count'
  | 'count_final'
  | 'claim_backup'
  | 'job_buyer'
  | 'job_supplier'
  | 'job_receiver'
  | 'job_arbiter'
  | 'test_money'
  | 'only_keeper'
  | 'count_closed'
  | 'use_form'
  | 'ask_good'
  | 'propose'
  | 'over_ordered'
  | 'nothing_yet'
  | 'only_this_order'
  | 'cannot_read'

/** The order as the clerk needs it: the rules' view, and the amounts exactly as the contract holds them. */
export interface Facts {
  view: OrderView
  receipts: ReceiptView[]
  /** What each count says, by its number: the count itself, or the supplier's claim. */
  counted: bigint[]
  held: bigint
  paid: bigint
  refunded: bigint
  advance: bigint
  /** How many of the ordered goods have not been counted and made final yet. */
  missing: bigint
  now: number
}

/** Where things stand: one sentence, and the figures it needs. */
function standing(step: Step, f: Facts): Say {
  const receipt = step.receipt === undefined ? undefined : f.receipts[step.receipt]
  const qty = step.receipt === undefined ? undefined : f.counted[step.receipt]
  switch (step.kind) {
    case 'accept':
      return { key: 'now_accept', time: f.view.acceptBy }
    case 'accept_late':
      return { key: 'now_accept_late' }
    case 'collect':
      return { key: 'now_collect', money: f.view.unpaid }
    case 'answer_claim':
      return { key: 'now_answer_claim', qty, time: windowEnd(f.view, receipt!) }
    case 'rule_dispute':
      return { key: 'now_rule_dispute', qty, time: rulingEnd(f.view, receipt!) }
    case 'rule_claim':
      return { key: 'now_rule_claim', time: rulingEnd(f.view, receipt!) }
    case 'dispute_window':
      return { key: 'now_dispute_window', qty, time: windowEnd(f.view, receipt!) }
    case 'settle':
      return { key: 'now_settle' }
    case 'more_goods':
      return { key: 'now_more_goods', time: f.view.deadline }
    case 'goods':
      return { key: 'now_goods', time: f.view.deadline }
    case 'claim_period':
      return { key: 'now_claim_period', time: claimsUntil(f.view) }
    case 'reclaim':
      return { key: 'now_reclaim', money: f.held }
  }
}

function over(f: Facts): Say[] | null {
  if (f.view.status === 'Cancelled') return [{ key: 'cancelled' }]
  if (f.view.status !== 'Closed') return null
  const done: Say[] = [{ key: 'finished', money: f.paid - f.view.unpaid, refunded: f.refunded }]
  return f.view.unpaid > 0n ? [{ key: 'now_collect', money: f.view.unpaid }] : done
}

/** `role` is who is asking, or null for someone who is not on the order. */
export function answer(topic: Topic, role: Role | null, f: Facts): Say[] {
  if (topic === 'who_does_what')
    return [{ key: 'job_buyer' }, { key: 'job_supplier' }, { key: 'job_receiver' }, { key: 'job_arbiter' }]
  if (topic === 'test_money') return [{ key: 'test_money' }]
  if (topic === 'other') return [{ key: 'only_this_order' }]
  // A count is handled by `reportCount`, which can offer a button.
  if (topic === 'report_count') return [{ key: 'only_keeper' }]

  const ended = over(f)
  if (ended) return ended

  const funded = f.view.status === 'Funded'
  const step = nextStep(f.view, f.receipts, f.now)!
  const here = standing(step, f)
  // Too late to accept: the only thing left is for the buyer to cancel.
  const lapsed = step.kind === 'accept_late'
  const last = claimsUntil(f.view)
  const back: Say[] = f.now <= last ? [{ key: 'rest_back', time: last }, { key: 'open_count' }] : [here]

  switch (topic) {
    case 'what_now':
      // While a count can be disputed, or while more goods may come, nobody has to act.
      if (step.kind === 'dispute_window' || step.kind === 'more_goods' || step.kind === 'settle') return [here]
      return [here, step.role === role ? { key: 'your_turn' } : { key: 'their_turn', role: step.role }]
    case 'money_safe': {
      const says: Say[] = [{ key: 'locked', money: f.held }]
      if (funded) return [...says, { key: 'can_cancel' }]
      says.push({ key: 'paid_by_count' })
      if (f.advance > 0n) says.push({ key: 'advance', money: f.advance })
      if (role === 'supplier' && f.now <= last) says.push({ key: 'not_before', time: last })
      return [...says, { key: 'trusts_count' }]
    }
    case 'when_paid':
      if (f.view.unpaid > 0n) return [here]
      if (lapsed) return [here]
      if (funded) return [{ key: 'accept_first' }, { key: 'how_paid', span: f.view.disputeWindow }]
      if (step.receipt !== undefined) return [here]
      if (f.now > f.view.deadline) return [here]
      return [{ key: 'how_paid', span: f.view.disputeWindow }]
    case 'short_delivery':
      return [{ key: 'paid_by_count' }, ...(f.advance > 0n ? [{ key: 'advance' as const, money: f.advance }] : []), ...back]
    case 'nothing_arrived':
      if (funded) return [here, { key: 'can_cancel' }]
      return [...(f.advance > 0n ? [{ key: 'advance' as const, money: f.advance }] : []), ...back]
    case 'count_wrong': {
      if (step.receipt === undefined) return [someArrived(f.receipts) ? { key: 'count_final' } : { key: 'no_count' }]
      const party = role === 'buyer' || role === 'supplier'
      if (step.kind === 'dispute_window' && party) return [here, { key: 'can_dispute' }]
      return [here]
    }
    case 'not_counted_yet':
      if (funded) return [lapsed ? here : { key: 'accept_first' }]
      if (step.receipt !== undefined || f.now > last) return [here]
      return [here, { key: 'claim_backup', time: last }]
  }
}

export interface Report {
  says: Say[]
  /** What a button can offer to sign. Null when there is nothing to offer. */
  offer: { action: Action; qty: bigint } | null
}

/** Someone says how many arrived. `qty` is in thousandths, or null when the message was not clear. */
export function reportCount(qty: bigint | null, role: Role | null, actions: Action[], f: Facts): Report {
  const no = (...says: Say[]): Report => ({ says, offer: null })
  const ended = over(f)
  if (ended) return no(...ended)
  if (role !== 'receiver') return no({ key: 'only_keeper' })
  if (f.view.status === 'Funded') return no(f.now > f.view.acceptBy ? { key: 'now_accept_late' } : { key: 'accept_first' })
  // While a claim is open the only possible step is to answer it, otherwise it is a new count.
  const possible = actions.filter((a) => a.kind === 'answer' || a.kind === 'record')
  if (possible.length === 0) return no({ key: 'count_closed' })
  if (f.view.lines.length > 1) return no({ key: 'use_form' })
  if (qty === null || qty <= 0n) return no({ key: 'ask_good' })
  const action = possible[0]!
  const says: Say[] = [{ key: 'propose', qty }]
  if (qty > f.missing) says.push({ key: 'over_ordered', qty: f.missing })
  return { says: [...says, { key: 'nothing_yet' }], offer: { action, qty } }
}
