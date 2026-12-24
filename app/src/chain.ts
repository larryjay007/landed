/** Everything that talks to Stellar testnet, for the page and for the clerk's server. */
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
import { refusals, tokenRefusal } from './errors'
import { parseMoney } from './money'

;(globalThis as { Buffer?: unknown }).Buffer ??= Buffer

export const landedId = deployment.landed.contractId
export const tokenId = deployment.token.contractId
export const tokenCode = deployment.token.code
const { rpcUrl, networkPassphrase } = deployment
const asset = new Asset(deployment.token.code, deployment.token.issuer)
const server = new rpc.Server(rpcUrl)

export const txLink = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`
export const contractLink = `https://stellar.expert/explorer/testnet/contract/${landedId}`

/** An account and its way of signing: a demo key, or the visitor's own wallet. */
export interface Signer {
  publicKey: string
  signTransaction: contract.SignTransaction
}

export const signerFor = (key: Keypair): Signer => ({
  publicKey: key.publicKey(),
  signTransaction: contract.basicNodeSigner(key, networkPassphrase).signTransaction,
})

const landed = (signer?: Signer) => new Landed({ contractId: landedId, rpcUrl, networkPassphrase, ...signer })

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

/** How many orders exist. They are numbered from 1. */
export const orderCount = async () => Number((await landed().order_count()).result)

/** The transaction reached the network and failed there, so nothing changed. */
class FailedOnChain extends Error {
  constructor() {
    super('The network did not accept the transaction. Please try again.')
  }
}

async function send<T>(assembled: contract.AssembledTransaction<contract.Result<T>>): Promise<T> {
  // A refusal by the token must be read first: `result` would take its number for one of ours.
  const simulation = assembled.simulation
  if (simulation && rpc.Api.isSimulationError(simulation)) {
    const words = tokenRefusal(simulation.error, simulation.events, assembled.options.contractId)
    if (words) throw new Error(words)
  }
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
  /** Seconds from now that the supplier has to accept. Never longer than the deadline. */
  acceptIn: number
  deadlineIn: number
  disputeWindow: number
  rulingWindow: number
}

export async function createOrder(signer: Signer, o: NewOrder, attempts = 4): Promise<number> {
  // Orders are numbered in sequence, so if someone else places one in the same few seconds, ours
  // was prepared for a number that is now taken and fails on chain. Nothing has happened in that
  // case, and preparing it again gets the next number. A wallet would ask to sign each time, so
  // wallet mode makes one attempt and asks the person to press again.
  for (let attempt = 1; ; attempt++) {
    try {
      return await createOnce(signer, o)
    } catch (error) {
      if (!(error instanceof FailedOnChain) || attempt >= attempts) throw error
      await new Promise((done) => setTimeout(done, 1000 + Math.random() * 3000))
    }
  }
}

async function createOnce(signer: Signer, o: NewOrder): Promise<number> {
  const now = Math.floor(chainNow())
  const id = await send(
    await landed(signer).create_order({
      buyer: o.buyer,
      supplier: o.supplier,
      receiver: o.receiver,
      arbiter: o.arbiter,
      token: tokenId,
      lines: [{ label: o.label, qty_ordered: o.qty, unit_price: o.price }],
      terms: {
        deadline: BigInt(now + o.deadlineIn),
        accept_by: BigInt(now + Math.min(o.acceptIn, o.deadlineIn)),
        dispute_window: BigInt(o.disputeWindow),
        ruling_window: BigInt(o.rulingWindow),
        advance_bps: o.advanceBps,
      },
    }),
  )
  return Number(id)
}

export const contractCalls = {
  accept: async (by: Signer, id: number) => void (await send(await landed(by).accept({ order_id: BigInt(id) }))),
  cancel: async (by: Signer, id: number) => void (await send(await landed(by).cancel({ order_id: BigInt(id) }))),
  reclaim: async (by: Signer, id: number) => void (await send(await landed(by).reclaim({ order_id: BigInt(id) }))),
  collect: async (by: Signer, id: number) => void (await send(await landed(by).withdraw({ order_id: BigInt(id) }))),
  record: async (by: Signer, id: number, line: number, qty: bigint) =>
    void (await send(await landed(by).record_receipt({ order_id: BigInt(id), line, qty, evidence: undefined }))),
  claim: async (by: Signer, id: number, line: number, qty: bigint) =>
    void (await send(await landed(by).claim_delivery({ order_id: BigInt(id), line, qty, evidence: undefined }))),
  answer: async (by: Signer, id: number, receipt: number, qty: bigint) =>
    void (await send(await landed(by).answer_claim({ order_id: BigInt(id), receipt, qty }))),
  dispute: async (by: Signer, id: number, receipt: number) =>
    void (await send(await landed(by).dispute({ order_id: BigInt(id), receipt, by: by.publicKey }))),
  rule: async (by: Signer, id: number, receipt: number, qty: bigint) =>
    void (await send(await landed(by).rule({ order_id: BigInt(id), receipt, qty_final: qty }))),
  settle: async (by: Signer, id: number, receipt: number) =>
    void (await send(await landed(by).settle_receipt({ order_id: BigInt(id), receipt }))),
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

// ---- test accounts: XLM for fees, the test dollar, and some to spend ------------------------

export async function fundFromFriendbot(address: string) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`https://friendbot.stellar.org/?addr=${address}`).catch(() => null)
    if (response?.ok) return
    if (attempt === 4) throw new Error('Stellar’s testnet faucet is not answering right now. Please try again in a minute.')
    await new Promise((done) => setTimeout(done, 2500))
  }
}

export interface Account {
  /** Whether the account exists on testnet, which needs some XLM. */
  funded: boolean
  /** Whether it can hold the test dollar. */
  holdsToken: boolean
  balance: bigint
}

export async function readAccount(address: string): Promise<Account> {
  const response = await fetch(`https://horizon-testnet.stellar.org/accounts/${address}`)
  if (response.status === 404) return { funded: false, holdsToken: false, balance: 0n }
  if (!response.ok) throw new Error('Could not read the account from testnet. Please try again.')
  const body = (await response.json()) as { balances: { asset_code?: string; asset_issuer?: string; balance: string }[] }
  const held = body.balances.find((b) => b.asset_code === deployment.token.code && b.asset_issuer === deployment.token.issuer)
  return { funded: true, holdsToken: !!held, balance: held ? (parseMoney(held.balance) ?? 0n) : 0n }
}

export async function openTrustline(signer: Signer) {
  const tx = new TransactionBuilder(await server.getAccount(signer.publicKey), { fee: BASE_FEE, networkPassphrase })
    .addOperation(Operation.changeTrust({ asset }))
    .setTimeout(180)
    .build()
  const { signedTxXdr, error } = await signer.signTransaction(tx.toXDR(), { networkPassphrase, address: signer.publicKey })
  if (error) throw new Error(error.message)
  const sent = await server.sendTransaction(TransactionBuilder.fromXDR(signedTxXdr, networkPassphrase))
  if (sent.status === 'ERROR') throw new Error('Stellar did not accept that. Please try again.')
  const done = await server.pollTransaction(sent.hash, { attempts: 30 })
  if (done.status !== 'SUCCESS') throw new Error('Stellar has not confirmed this yet. Refresh the page in a moment.')
}

export async function claimTestDollars(signer: Signer) {
  const faucet = new Faucet({ contractId: deployment.faucet.contractId, rpcUrl, networkPassphrase, ...signer })
  await send(await faucet.claim({ to: signer.publicKey }))
}
