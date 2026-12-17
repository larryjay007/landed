/** Everything that talks to Stellar testnet. The app has no server of its own. */
import { Buffer } from 'buffer'
import {
  Asset,
  BASE_FEE,
  Keypair,
  Operation,
  TransactionBuilder,
  contract,
  nativeToScVal,
  rpc,
  scValToNative,
} from '@stellar/stellar-sdk'
import deployment from '../../deployments/testnet.json'
import { Client as Faucet } from './bindings/faucet'
import { Client as Landed, type Order, type Receipt } from './bindings/landed'
import type { OrderView, ReceiptView } from './actions'

;(globalThis as { Buffer?: unknown }).Buffer ??= Buffer

export const landedId = deployment.landed.contractId
export const tokenId = deployment.token.contractId
export const tokenCode = deployment.token.code
const { rpcUrl, networkPassphrase } = deployment
const asset = new Asset(deployment.token.code, deployment.token.issuer)
const server = new rpc.Server(rpcUrl)

export const txLink = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`
export const contractLink = `https://stellar.expert/explorer/testnet/contract/${landedId}`

/** The contract's error names, in words. */
const refusals: Record<string, string> = {
  NoSuchOrder: 'There is no order with that number.',
  BadRoles: 'The supplier cannot also count or judge their own delivery, and the arbiter must be someone else.',
  BadLines: 'Check the item, the quantity and the price.',
  WrongStatus: 'The order has moved on, so this is no longer possible. The page will refresh.',
  DeadlinePassed: 'The deadline for this has passed.',
  DeadlineNotReached: 'It is too early to take the money back.',
  WrongReceiptState: 'This count has moved on, so this is no longer possible. The page will refresh.',
  DisputeWindowClosed: 'The time to dispute this count is over.',
  DisputeWindowOpen: 'This count can still be disputed. Wait a few seconds and try again.',
  ReceiptsOpen: 'A count is still open. It has to be settled first.',
  AcceptByPassed: 'The time to accept this order is over.',
  RulingWindowOpen: 'The arbiter still has time to decide. Wait a few seconds and try again.',
  RulingWindowClosed: 'The arbiter’s time to decide is over.',
  ClaimOpen: 'The supplier has already claimed a delivery on this line. That claim has to be answered first.',
  ResponseWindowOpen: 'The store keeper still has time to answer. Wait a few seconds and try again.',
  ResponseWindowClosed: 'The store keeper’s time to answer is over. It is with the arbiter now.',
  TooManyReceipts: 'This order already holds as many counts as it can.',
  TooManyClaims: 'This order already holds as many claims as it can.',
}

const signerFor = (key: Keypair) => ({
  publicKey: key.publicKey(),
  ...contract.basicNodeSigner(key, networkPassphrase),
})

const landed = (key?: Keypair) =>
  new Landed({ contractId: landedId, rpcUrl, networkPassphrase, ...(key ? signerFor(key) : {}) })

export interface OrderData {
  id: number
  order: Order
  receipts: Receipt[]
  view: OrderView
  receiptViews: ReceiptView[]
}

export async function loadOrder(id: number): Promise<OrderData> {
  const client = landed()
  const found = (await client.get_order({ order_id: BigInt(id) })).result
  if (found.isErr()) throw new Error(refusals[found.unwrapErr().message] ?? found.unwrapErr().message)
  const order = found.unwrap()
  const receipts = await Promise.all(
    Array.from({ length: order.receipt_count }, async (_, number) =>
      (await client.get_receipt({ order_id: BigInt(id), receipt: number })).result.unwrap(),
    ),
  )
  return {
    id,
    order,
    receipts,
    view: {
      status: order.status.tag,
      acceptBy: Number(order.accept_by),
      deadline: Number(order.deadline),
      disputeWindow: Number(order.dispute_window),
      rulingWindow: Number(order.ruling_window),
      unpaid: order.unpaid,
      openReceipts: order.open_receipts,
      lines: order.lines.map((line) => ({ claimOpen: line.claim_open })),
    },
    receiptViews: receipts.map((r, number) => ({
      number,
      line: r.line,
      state: r.state.tag,
      recordedAt: Number(r.recorded_at),
      disputedAt: Number(r.disputed_at),
      qtyFinal: r.qty_final,
    })),
  }
}

/** The transaction reached the network and failed there, so nothing changed. */
class FailedOnChain extends Error {
  constructor() {
    super('The network did not accept the transaction. Please try again.')
  }
}

async function send<T>(assembled: contract.AssembledTransaction<contract.Result<T>>): Promise<T> {
  const simulated = assembled.result
  if (simulated.isErr()) throw new Error(refusals[simulated.unwrapErr().message] ?? simulated.unwrapErr().message)
  const sent = await assembled.signAndSend()
  const status = sent.getTransactionResponse?.status
  if (status === 'FAILED') throw new FailedOnChain()
  if (status !== 'SUCCESS') throw new Error('Stellar has not confirmed this yet. Refresh the page in a moment.')
  return sent.result.unwrap()
}

export interface NewOrder {
  buyer: string
  supplier: string
  receiver: string
  arbiter: string
  label: string
  qty: bigint
  price: bigint
  advanceBps: number
  deadlineIn: number
  disputeWindow: number
  rulingWindow: number
}

export async function createOrder(key: Keypair, o: NewOrder): Promise<number> {
  // Orders are numbered in sequence, so if someone else places one in the same few seconds, ours
  // was prepared for a number that is now taken and fails on chain. Nothing has happened in that
  // case, and preparing it again gets the next number.
  for (let attempt = 1; ; attempt++) {
    try {
      return await createOnce(key, o)
    } catch (error) {
      if (!(error instanceof FailedOnChain) || attempt === 4) throw error
      await new Promise((done) => setTimeout(done, 1000 + Math.random() * 3000))
    }
  }
}

async function createOnce(key: Keypair, o: NewOrder): Promise<number> {
  const deadline = BigInt(Math.floor(chainNow()) + o.deadlineIn)
  const id = await send(
    await landed(key).create_order({
      buyer: o.buyer,
      supplier: o.supplier,
      receiver: o.receiver,
      arbiter: o.arbiter,
      token: tokenId,
      lines: [{ label: o.label, qty_ordered: o.qty, unit_price: o.price }],
      terms: {
        deadline,
        accept_by: deadline,
        dispute_window: BigInt(o.disputeWindow),
        ruling_window: BigInt(o.rulingWindow),
        advance_bps: o.advanceBps,
      },
    }),
  )
  return Number(id)
}

export const contractCalls = {
  accept: async (key: Keypair, id: number) => void (await send(await landed(key).accept({ order_id: BigInt(id) }))),
  cancel: async (key: Keypair, id: number) => void (await send(await landed(key).cancel({ order_id: BigInt(id) }))),
  reclaim: async (key: Keypair, id: number) => void (await send(await landed(key).reclaim({ order_id: BigInt(id) }))),
  collect: async (key: Keypair, id: number) => void (await send(await landed(key).withdraw({ order_id: BigInt(id) }))),
  record: async (key: Keypair, id: number, line: number, qty: bigint) =>
    void (await send(await landed(key).record_receipt({ order_id: BigInt(id), line, qty, evidence: undefined }))),
  claim: async (key: Keypair, id: number, line: number, qty: bigint) =>
    void (await send(await landed(key).claim_delivery({ order_id: BigInt(id), line, qty, evidence: undefined }))),
  answer: async (key: Keypair, id: number, receipt: number, qty: bigint) =>
    void (await send(await landed(key).answer_claim({ order_id: BigInt(id), receipt, qty }))),
  dispute: async (key: Keypair, id: number, receipt: number) =>
    void (await send(await landed(key).dispute({ order_id: BigInt(id), receipt, by: key.publicKey() }))),
  rule: async (key: Keypair, id: number, receipt: number, qty: bigint) =>
    void (await send(await landed(key).rule({ order_id: BigInt(id), receipt, qty_final: qty }))),
  settle: async (key: Keypair, id: number, receipt: number) =>
    void (await send(await landed(key).settle_receipt({ order_id: BigInt(id), receipt }))),
}

// ---- the clock -------------------------------------------------------------------------------

/** How far the chain's clock is from this device's, in seconds. */
let clockOffset = 0

export async function syncClock() {
  try {
    const response = await fetch('https://horizon-testnet.stellar.org/ledgers?order=desc&limit=1')
    if (!response.ok) return
    const body = (await response.json()) as { _embedded: { records: { closed_at: string }[] } }
    clockOffset = (Date.parse(body._embedded.records[0]!.closed_at) - Date.now()) / 1000
  } catch {
    // Keep the device's clock. The contract decides in the end.
  }
}

/** Seconds, on the chain's clock: the close time of about the newest ledger. */
export const chainNow = () => Date.now() / 1000 + clockOffset

// ---- history, from the contract's events -----------------------------------------------------

export interface HistoryEntry {
  id: string
  at: string
  tx: string
  name: string
  data: Record<string, unknown>
}

/** RPC keeps about seven days of events. Older orders have no history here. */
export async function loadHistory(orderId: number): Promise<HistoryEntry[]> {
  const health = await server.getHealth()
  const filters = [
    {
      type: 'contract' as const,
      contractIds: [landedId],
      topics: [
        ['*', nativeToScVal(BigInt(orderId), { type: 'u64' }).toXDR('base64')],
        ['*', nativeToScVal(BigInt(orderId), { type: 'u64' }).toXDR('base64'), '*'],
      ],
    },
  ]
  const entries: HistoryEntry[] = []
  let cursor: string | undefined
  for (let page = 0; page < 30; page++) {
    const response: rpc.Api.GetEventsResponse = await server.getEvents(
      cursor
        ? { filters, cursor, limit: 100 }
        : { filters, startLedger: Math.max(health.oldestLedger + 10, deploymentLedger), limit: 100 },
    )
    for (const event of response.events) {
      entries.push({
        id: event.id,
        at: event.ledgerClosedAt,
        tx: event.txHash,
        name: String(scValToNative(event.topic[0]!)),
        data: scValToNative(event.value) as Record<string, unknown>,
      })
    }
    cursor = response.cursor
    // A cursor starts with the ledger it has read up to, shifted left 32 bits.
    if (!cursor || Number(BigInt(cursor.split('-')[0]!) >> 32n) >= response.latestLedger - 1) break
  }
  return entries
}

/** The ledger to start reading history from. Set once, from the contract's deploy time. */
let deploymentLedger = 0

export async function findDeploymentLedger() {
  const health = await server.getHealth()
  // Ledgers close about every five seconds. Start a little before the deployment.
  const age = (Date.now() - Date.parse(deployment.deployedAt)) / 1000
  deploymentLedger = Math.max(health.oldestLedger + 10, health.latestLedger - Math.ceil(age / 4) - 500)
}

// ---- setting up a visitor's test accounts ----------------------------------------------------

export async function fundFromFriendbot(key: Keypair) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`https://friendbot.stellar.org/?addr=${key.publicKey()}`).catch(() => null)
    if (response?.ok) return
    if (attempt === 4) throw new Error('Stellar’s testnet faucet is not answering right now. Please try again in a minute.')
    await new Promise((done) => setTimeout(done, 2500))
  }
}

export async function openTrustline(key: Keypair) {
  const tx = new TransactionBuilder(await server.getAccount(key.publicKey()), { fee: BASE_FEE, networkPassphrase })
    .addOperation(Operation.changeTrust({ asset }))
    .setTimeout(60)
    .build()
  tx.sign(key)
  const sent = await server.sendTransaction(tx)
  if (sent.status === 'ERROR') throw new Error('Could not set up the test account. Please try again.')
  const done = await server.pollTransaction(sent.hash, { attempts: 30 })
  if (done.status !== 'SUCCESS') throw new Error('Could not set up the test account. Please try again.')
}

export async function claimTestDollars(key: Keypair) {
  const faucet = new Faucet({ contractId: deployment.faucet.contractId, rpcUrl, networkPassphrase, ...signerFor(key) })
  await send(await faucet.claim({ to: key.publicKey() }))
}
