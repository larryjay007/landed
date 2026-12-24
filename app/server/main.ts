/** Wires the clerk to Stellar testnet, the model and the hosting. Two secrets, both from the environment. */
import { Keypair } from '@stellar/stellar-sdk'
import { chainNow, contractCalls, loadOrder, orderCount, signerFor, syncClock, tokenId } from '../src/chain'
import { finish } from './finish'
import { makeHandler } from './handler'
import { understand } from './understand'

declare const process: { env: Record<string, string | undefined> }
const { GEMINI_API_KEY = '', CLERK_SECRET = '' } = process.env

let queue: Promise<unknown> = Promise.resolve()
/** One transaction at a time from the clerk's account, or two would use the same sequence number. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = queue.then(work, work)
  queue = mine.catch(() => {})
  return mine
}

export const handle = makeHandler({
  understand: (message) => understand(message, GEMINI_API_KEY),
  orderCount,
  finish: (order) =>
    inTurn(async () => {
      const signer = signerFor(Keypair.fromSecret(CLERK_SECRET))
      await syncClock()
      return finish(order, {
        load: loadOrder,
        now: chainNow,
        settle: (id, receipt) => contractCalls.settle(signer, id, receipt),
        collect: (id) => contractCalls.collect(signer, id),
        tokenId,
        pause: (ms) => new Promise((done) => setTimeout(done, ms)),
      })
    }),
})
