/**
 * The four people in the demo. Their testnet keys are made in the visitor's browser, kept in its
 * local storage so a reload does not lose them, and never sent anywhere.
 */
import { Keypair } from '@stellar/stellar-sdk'
import type { Role } from './actions'
import { claimTestDollars, fundFromFriendbot, landedId, openTrustline, signerFor } from './chain'

export type Cast = Record<Role, Keypair>

export const roles: Role[] = ['buyer', 'supplier', 'receiver', 'arbiter']
export const roleNames: Record<Role, string> = {
  buyer: 'Buyer',
  supplier: 'Supplier',
  receiver: 'Store keeper',
  arbiter: 'Arbiter',
}

/** What each person does, to follow their name: "The arbiter steps in only if…". */
export const roleJobs: Record<Role, string> = {
  buyer: 'locks the money for the order, and gets back whatever is not owed for goods that arrived.',
  supplier: 'sees the money is locked, accepts, delivers the goods, and is paid for the number that arrived.',
  receiver: 'counts the goods when they arrive. This is someone both sides trust, such as a clearing agent or an inspector.',
  arbiter:
    'steps in only if there is a disagreement: a count is disputed, or nobody answers when the supplier says they delivered. They decide how many arrived. They cannot take or move the money.',
}

// Tied to the contract's address: after a redeploy the old accounts hold the wrong token.
const storageKey = `landed-demo:${landedId}`

export function loadCast(): Cast | null {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Record<Role, string> | null
    if (!saved) return null
    return Object.fromEntries(roles.map((role) => [role, Keypair.fromSecret(saved[role])])) as Cast
  } catch {
    return null
  }
}

export function forgetCast() {
  localStorage.removeItem(storageKey)
}

export async function makeCast(progress: (message: string) => void): Promise<Cast> {
  const cast = Object.fromEntries(roles.map((role) => [role, Keypair.random()])) as Cast
  progress('Making four test accounts…')
  await Promise.all(roles.map((role) => fundFromFriendbot(cast[role].publicKey())))
  progress('Letting the buyer and the supplier hold test dollars…')
  await Promise.all([openTrustline(signerFor(cast.buyer)), openTrustline(signerFor(cast.supplier))])
  progress('Giving the buyer 100,000 test dollars…')
  await claimTestDollars(signerFor(cast.buyer))
  // Saved only once everything worked, so a half-made set is never reused.
  localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(roles.map((r) => [r, cast[r].secret()]))))
  return cast
}
