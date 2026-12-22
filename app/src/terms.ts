/**
 * The rules for an order placed with real wallets: who may be who, and how long each step gets.
 * The address rules mirror the contract's, so the form can explain a problem before anything is
 * signed. The contract is still what decides.
 */
import { StrKey } from '@stellar/stellar-sdk'
import { formatMoney, formatQty, lineValue, parseMoney, parseQty } from './money'
import type { Role } from './actions'

export type Parties = Record<Role, string>

const words: Record<Exclude<Role, 'buyer'>, string> = {
  supplier: 'supplier',
  receiver: 'store keeper',
  arbiter: 'arbiter',
}

/** What is wrong with these four addresses, or an empty string if the contract will take them. */
export function partiesProblem(p: Parties): string {
  for (const role of ['supplier', 'receiver', 'arbiter'] as const) {
    if (!p[role]) return `Add the ${words[role]}’s address.`
    if (!StrKey.isValidEd25519PublicKey(p[role]))
      return `The ${words[role]}’s address is not a Stellar account. It starts with G and has 56 characters.`
  }
  if (p.supplier === p.buyer) return 'You cannot be your own supplier.'
  if (p.receiver === p.supplier) return 'The supplier cannot count their own delivery. Choose another store keeper.'
  if (p.arbiter === p.buyer || p.arbiter === p.supplier || p.arbiter === p.receiver)
    return 'The arbiter has to be someone else: not the buyer, the supplier or the store keeper.'
  return ''
}

/** Allowed by the contract, but the supplier is then trusting the buyer's own count. */
export const buyerCountsOwnGoods = (p: Pick<Parties, 'buyer' | 'receiver'>) => p.buyer === p.receiver

const MINUTE = 60
const DAY = 24 * 60 * 60

/**
 * The accept-by time is always well before the deadline, so a supplier cannot accept at the last
 * moment, take the up-front share and have no time left to deliver.
 */
export const walletTimings = {
  local: { name: 'Delivery within 14 days', acceptIn: 3 * DAY, deadlineIn: 14 * DAY, disputeWindow: 2 * DAY, rulingWindow: 5 * DAY },
  sea: { name: 'Shipped by sea: 90 days', acceptIn: 7 * DAY, deadlineIn: 90 * DAY, disputeWindow: 3 * DAY, rulingWindow: 7 * DAY },
  testing: { name: 'Testing: 30 minutes', acceptIn: 15 * MINUTE, deadlineIn: 30 * MINUTE, disputeWindow: 2 * MINUTE, rulingWindow: 5 * MINUTE },
}

export type Timing = keyof typeof walletTimings

/** "14 days", "2 hours", "15 minutes": for showing an order's time limits. */
export function span(seconds: number): string {
  const [size, unit] = seconds >= 2 * DAY ? [DAY, 'days'] : seconds >= 2 * 3600 ? [3600, 'hours'] : seconds >= 2 * MINUTE ? [MINUTE, 'minutes'] : [1, 'seconds']
  return `${Math.round(seconds / size)} ${unit}`
}

export const shortAddress = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`

/** The contract's limits on one line (MAX_LABEL_BYTES, MAX_QTY, MAX_PRICE). */
export const limits = { labelBytes: 64, qty: 1_000_000_000_000n, price: 1_000_000_000_000_000_000n }

/** What is being bought, checked the way the contract will check it. `problem` is empty when it is fine. */
export function readLine(label: string, qtyText: string, priceText: string) {
  const qty = parseQty(qtyText)
  const price = parseMoney(priceText)
  const total = qty && price ? lineValue(qty, price) : null
  const labelBytes = new TextEncoder().encode(label.trim()).length

  let problem = ''
  if (labelBytes === 0) problem = 'Say what you are buying.'
  else if (labelBytes > limits.labelBytes) problem = 'Make the description shorter: it can be up to 64 letters.'
  else if (!qty) problem = 'The quantity must be a number above zero, with up to 3 decimals.'
  else if (qty > limits.qty) problem = `The quantity can be at most ${formatQty(limits.qty)}.`
  else if (!price) problem = 'The price must be a number above zero, with up to 7 decimals.'
  else if (price > limits.price) problem = `The price of one can be at most ${formatMoney(limits.price)}.`
  else if (!total) problem = 'This order is worth too little to lock.'

  return { qty, price, total, problem }
}
