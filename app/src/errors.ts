/**
 * The words a person sees when an action fails.
 *
 * The contract, the test token and the faucet each refuse a call with a bare number, and the numbers
 * overlap: the token's 10 means "not enough money", the contract's 10 means "deadline passed". So the
 * number alone is never trusted: the network's diagnostic events say which contract raised it.
 */
import { StrKey, scValToNative, type xdr } from '@stellar/stellar-sdk'

/** The contract's and the faucet's error names, in words. */
export const refusals: Record<string, string> = {
  NoSuchOrder: 'There is no order with that number.',
  NoSuchReceipt: 'There is no count with that number on this order.',
  NoSuchLine: 'There is no such item on this order.',
  BadRoles: 'The supplier cannot also count or judge their own delivery, and the arbiter must be someone else.',
  BadLines: 'Check the item, the quantity and the price.',
  BadDeadline: 'The delivery deadline must be in the future and within a year.',
  BadDisputeWindow: 'The time to dispute a count must be between one second and 30 days.',
  BadQuantity: 'That quantity is not allowed. Use a number that is not negative and not too large.',
  WrongStatus: 'The order has moved on, so this is no longer possible. The page will refresh.',
  DeadlinePassed: 'The deadline for this has passed.',
  DeadlineNotReached: 'It is too early to take the money back.',
  WrongReceiptState: 'This count has moved on, so this is no longer possible. The page will refresh.',
  DisputeWindowClosed: 'The time to dispute this count is over.',
  TooManyReceipts: 'This order already holds as many counts as it can.',
  ReceiptsOpen: 'A count is still open. It has to be settled first.',
  Overflow: 'These numbers are too large for the contract. Nothing was changed.',
  Inconsistent: 'The contract’s figures do not agree, so it refused. Nothing was changed. Please report this.',
  DisputeWindowOpen: 'This count can still be disputed. Wait a few seconds and try again.',
  BadAcceptBy: 'The time to accept must be in the future and no later than the delivery deadline.',
  BadAdvance: 'The up-front share cannot be more than half the order.',
  AcceptByPassed: 'The time to accept this order is over.',
  BadRulingWindow: 'The arbiter’s time must be between one second and 30 days.',
  RulingWindowOpen: 'The arbiter still has time to decide. Wait a few seconds and try again.',
  RulingWindowClosed: 'The arbiter’s time to decide is over.',
  NotAParty: 'Only the buyer or the supplier of this order can dispute a count.',
  ClaimOpen: 'The supplier has already claimed a delivery on this line. That claim has to be answered first.',
  ResponseWindowOpen: 'The store keeper still has time to answer. Wait a few seconds and try again.',
  ResponseWindowClosed: 'The store keeper’s time to answer is over. It is with the arbiter now.',
  TooManyClaims: 'This order already holds as many claims as it can.',
  AlreadyClaimed: 'This account has already had its test dollars. The faucet gives them once.',
}

/** The Stellar asset contract's own numbers. */
const tokenRefusals: Record<number, string> = {
  10: 'There are not enough test dollars in the account that has to pay. Nothing was sent.',
  11: 'The token’s issuer has frozen one of these accounts, so the money cannot move.',
  13: 'One of the accounts in this order cannot hold the test dollar yet. It has to add it first.',
}

/** The contract that raised the first error of a refused call, or null if the events do not say. */
export function refusingContract(events: xdr.DiagnosticEvent[]): string | null {
  for (const diagnostic of events) {
    const event = diagnostic.event()
    const id = event.contractId()
    const topic = event.body().v0().topics()[0]
    if (id && topic && scValToNative(topic) === 'error') return StrKey.encodeContract(id as unknown as Parameters<typeof StrKey.encodeContract>[0])
  }
  return null
}

/**
 * For a call that was refused before sending: the words to use if the refusal came from another
 * contract than the one we called (the token), or null to leave it to the caller's own error names.
 */
export function tokenRefusal(error: string, events: xdr.DiagnosticEvent[], called: string): string | null {
  const code = /Error\(Contract, #(\d+)\)/.exec(error)?.[1]
  const from = refusingContract(events)
  if (!code || !from || from === called) return null
  return tokenRefusals[Number(code)] ?? 'The test dollar refused this transfer, so nothing happened.'
}

/** What the network or the SDK throws that would otherwise reach the screen raw. */
export function readable(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  // The testnet charges steeply for storage while its total data is over the network's target, and a
  // transaction's fee field holds only about 429 XLM. The SDK refuses to build anything dearer.
  if (message.includes('exceeds the maximum uint32')) {
    return (
      'Stellar’s test network is charging unusually high storage fees right now, so this could not be sent. ' +
      'Nothing was changed. Please try again later; the ten recorded orders on the home page can still be opened.'
    )
  }
  if (message.includes('Account not found')) return 'This account has no test XLM yet, so it cannot send anything.'
  if (message.includes('txInsufficientBalance')) return 'This account does not have enough test XLM to pay the network fee.'
  return message
}
